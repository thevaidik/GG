package lambda

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"time"
)

// APIGatewayV2HTTPRequest represents the input payload received from AWS Lambda Function URL
// or API Gateway HTTP API (v2) and REST API (v1).
type APIGatewayV2HTTPRequest struct {
	RawPath               string            `json:"rawPath"`
	Path                  string            `json:"path,omitempty"`
	RawQueryString        string            `json:"rawQueryString,omitempty"`
	QueryStringParameters map[string]string `json:"queryStringParameters,omitempty"`
	Headers               map[string]string `json:"headers,omitempty"`
	RequestContext        RequestContext    `json:"requestContext,omitempty"`
	HTTPMethod            string            `json:"httpMethod,omitempty"`
	Body                  string            `json:"body,omitempty"`
	IsBase64Encoded       bool              `json:"isBase64Encoded"`
}

// RequestContext holds API Gateway request context metadata.
type RequestContext struct {
	HTTP HTTPContext `json:"http,omitempty"`
}

// HTTPContext holds HTTP-specific request details.
type HTTPContext struct {
	Method    string `json:"method,omitempty"`
	Path      string `json:"path,omitempty"`
	SourceIP  string `json:"sourceIp,omitempty"`
	UserAgent string `json:"userAgent,omitempty"`
}

// APIGatewayV2HTTPResponse represents the JSON response structure returned to AWS Lambda runtime.
type APIGatewayV2HTTPResponse struct {
	StatusCode      int               `json:"statusCode"`
	Headers         map[string]string `json:"headers"`
	Body            string            `json:"body"`
	IsBase64Encoded bool              `json:"isBase64Encoded"`
}

// EventToHTTPRequest translates an incoming Lambda event into a standard Go *http.Request.
func EventToHTTPRequest(event APIGatewayV2HTTPRequest) (*http.Request, error) {
	method := event.RequestContext.HTTP.Method
	if method == "" {
		method = event.HTTPMethod
	}
	if method == "" {
		method = http.MethodGet
	}
	method = strings.ToUpper(method)

	targetPath := event.RawPath
	if targetPath == "" {
		targetPath = event.Path
	}
	if targetPath == "" {
		targetPath = "/"
	}

	queryString := event.RawQueryString
	if queryString == "" && len(event.QueryStringParameters) > 0 {
		values := url.Values{}
		for k, v := range event.QueryStringParameters {
			values.Set(k, v)
		}
		queryString = values.Encode()
	}

	fullURI := targetPath
	if queryString != "" {
		fullURI = fullURI + "?" + queryString
	}

	var bodyBytes []byte
	if event.IsBase64Encoded && event.Body != "" {
		decoded, err := base64.StdEncoding.DecodeString(event.Body)
		if err != nil {
			return nil, fmt.Errorf("failed to decode base64 request body: %w", err)
		}
		bodyBytes = decoded
	} else if event.Body != "" {
		bodyBytes = []byte(event.Body)
	}

	req, err := http.NewRequest(method, fullURI, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, fmt.Errorf("failed to construct http.Request: %w", err)
	}

	for k, v := range event.Headers {
		req.Header.Set(k, v)
	}
	if host := req.Header.Get("Host"); host != "" {
		req.Host = host
	} else if host := event.Headers["host"]; host != "" {
		req.Host = host
	}
	if event.RequestContext.HTTP.SourceIP != "" {
		req.RemoteAddr = event.RequestContext.HTTP.SourceIP
	}

	return req, nil
}

// isBinaryContentType checks if the Content-Type header specifies binary content requiring base64 encoding.
func isBinaryContentType(contentType string) bool {
	ct := strings.ToLower(contentType)
	return strings.Contains(ct, "application/wasm") ||
		strings.Contains(ct, "application/octet-stream") ||
		strings.Contains(ct, "image/") ||
		strings.Contains(ct, "audio/") ||
		strings.Contains(ct, "video/")
}

// HTTPResponseToEvent converts an httptest.ResponseRecorder result into an APIGatewayV2HTTPResponse.
func HTTPResponseToEvent(rec *httptest.ResponseRecorder) APIGatewayV2HTTPResponse {
	statusCode := rec.Code
	if statusCode == 0 {
		statusCode = http.StatusOK
	}

	headers := make(map[string]string)
	for k, v := range rec.Header() {
		if len(v) > 0 {
			headers[strings.ToLower(k)] = v[0]
		}
	}

	contentType := headers["content-type"]
	isBinary := isBinaryContentType(contentType)

	var body string
	if isBinary {
		body = base64.StdEncoding.EncodeToString(rec.Body.Bytes())
	} else {
		body = rec.Body.String()
	}

	return APIGatewayV2HTTPResponse{
		StatusCode:      statusCode,
		Headers:         headers,
		Body:            body,
		IsBase64Encoded: isBinary,
	}
}

// InvokeHandler unmarshals an event payload, dispatches it to the http.Handler, and returns the Lambda response.
func InvokeHandler(router http.Handler, payload []byte) (APIGatewayV2HTTPResponse, error) {
	var event APIGatewayV2HTTPRequest
	if err := json.Unmarshal(payload, &event); err != nil {
		return APIGatewayV2HTTPResponse{
			StatusCode: http.StatusBadRequest,
			Headers: map[string]string{
				"content-type": "application/json",
			},
			Body:            `{"error":"failed to parse lambda event"}`,
			IsBase64Encoded: false,
		}, err
	}

	req, err := EventToHTTPRequest(event)
	if err != nil {
		return APIGatewayV2HTTPResponse{
			StatusCode: http.StatusBadRequest,
			Headers: map[string]string{
				"content-type": "application/json",
			},
			Body:            fmt.Sprintf(`{"error":"invalid request: %s"}`, err.Error()),
			IsBase64Encoded: false,
		}, err
	}

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	return HTTPResponseToEvent(rec), nil
}

// StartRuntimeLoop executes the AWS Lambda custom runtime polling loop.
func StartRuntimeLoop(handler http.Handler, runtimeAPI string) {
	client := &http.Client{
		Timeout: 0,
	}

	nextURL := fmt.Sprintf("http://%s/2018-06-01/runtime/invocation/next", runtimeAPI)

	for {
		resp, err := client.Get(nextURL)
		if err != nil {
			log.Printf("Error polling next lambda invocation: %v", err)
			time.Sleep(100 * time.Millisecond)
			continue
		}

		reqID := resp.Header.Get("Lambda-Runtime-Aws-Request-Id")
		payload, err := io.ReadAll(resp.Body)
		_ = resp.Body.Close()

		if err != nil {
			log.Printf("Error reading lambda invocation body: %v", err)
			continue
		}

		apiGatewayResp, err := InvokeHandler(handler, payload)
		if err != nil {
			log.Printf("Error executing handler for request ID %s: %v", reqID, err)
			postError(client, runtimeAPI, reqID, err)
			continue
		}

		postResponse(client, runtimeAPI, reqID, apiGatewayResp)
	}
}

func postResponse(client *http.Client, runtimeAPI, reqID string, resp APIGatewayV2HTTPResponse) {
	respBytes, err := json.Marshal(resp)
	if err != nil {
		postError(client, runtimeAPI, reqID, err)
		return
	}

	respURL := fmt.Sprintf("http://%s/2018-06-01/runtime/invocation/%s/response", runtimeAPI, reqID)
	_, err = client.Post(respURL, "application/json", bytes.NewReader(respBytes))
	if err != nil {
		log.Printf("Error posting lambda response for %s: %v", reqID, err)
	}
}

func postError(client *http.Client, runtimeAPI, reqID string, handlerErr error) {
	errPayload := map[string]string{
		"errorMessage": handlerErr.Error(),
		"errorType":    "UnhandledError",
	}
	errBytes, _ := json.Marshal(errPayload)

	errURL := fmt.Sprintf("http://%s/2018-06-01/runtime/invocation/%s/error", runtimeAPI, reqID)
	_, _ = client.Post(errURL, "application/json", bytes.NewReader(errBytes))
}
