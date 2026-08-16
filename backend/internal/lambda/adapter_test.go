package lambda

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"gamegram/backend/internal/api"
	"gamegram/backend/internal/store"
	"gamegram/backend/static"
)

func setupTestRouter() http.Handler {
	s := store.NewStore()
	return api.NewRouter(s, static.GamesFS, "aws-lambda")
}

func TestAdapter_APIGatewayV2Request(t *testing.T) {
	router := setupTestRouter()

	event := APIGatewayV2HTTPRequest{
		RawPath: "/health",
		RequestContext: RequestContext{
			HTTP: HTTPContext{
				Method: "GET",
			},
		},
		Headers: map[string]string{
			"host": "api.gamegram.com",
		},
	}

	payload, err := json.Marshal(event)
	if err != nil {
		t.Fatalf("failed to marshal event: %v", err)
	}

	resp, err := InvokeHandler(router, payload)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		t.Errorf("resp.StatusCode = %d; want 200", resp.StatusCode)
	}
	if resp.IsBase64Encoded {
		t.Errorf("expected IsBase64Encoded = false for health JSON")
	}
	if !strings.Contains(resp.Body, `"status":"ok"`) && !strings.Contains(resp.Body, `"status": "ok"`) {
		t.Errorf("expected status ok in body, got %s", resp.Body)
	}
}

func TestAdapter_APIGatewayV1Fallback(t *testing.T) {
	router := setupTestRouter()

	event := APIGatewayV2HTTPRequest{
		Path:       "/api/games",
		HTTPMethod: "GET",
	}

	payload, _ := json.Marshal(event)
	resp, err := InvokeHandler(router, payload)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("resp.StatusCode = %d; want 200", resp.StatusCode)
	}
	if !strings.Contains(resp.Body, "cyber-leap") {
		t.Errorf("expected cyber-leap in games response, got %s", resp.Body)
	}
}

func TestAdapter_Base64RequestBody(t *testing.T) {
	router := setupTestRouter()

	bodyJSON := `{"game_id": "cyber-leap", "player_id": "usr_lambda", "player_name": "LambdaUser", "score": 750}`
	b64Body := base64.StdEncoding.EncodeToString([]byte(bodyJSON))

	event := APIGatewayV2HTTPRequest{
		RawPath:         "/api/scores",
		HTTPMethod:      "POST",
		Body:            b64Body,
		IsBase64Encoded: true,
	}

	payload, _ := json.Marshal(event)
	resp, err := InvokeHandler(router, payload)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("resp.StatusCode = %d; want 201 (body: %s)", resp.StatusCode, resp.Body)
	}
	if !strings.Contains(resp.Body, "usr_lambda") {
		t.Errorf("expected usr_lambda in body, got %s", resp.Body)
	}
}

func TestAdapter_BinaryResponseBase64(t *testing.T) {
	router := setupTestRouter()

	// WASM binary request
	eventWasm := APIGatewayV2HTTPRequest{
		RawPath:    "/games/cyber-leap/game.wasm",
		HTTPMethod: "GET",
	}
	payloadWasm, _ := json.Marshal(eventWasm)
	respWasm, err := InvokeHandler(router, payloadWasm)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if respWasm.StatusCode != http.StatusOK {
		t.Fatalf("respWasm.StatusCode = %d; want 200", respWasm.StatusCode)
	}
	if !respWasm.IsBase64Encoded {
		t.Errorf("expected IsBase64Encoded = true for WASM binary")
	}

	decodedWasm, err := base64.StdEncoding.DecodeString(respWasm.Body)
	if err != nil {
		t.Fatalf("failed to decode base64 wasm body: %v", err)
	}
	if len(decodedWasm) < 4 || string(decodedWasm[1:4]) != "asm" {
		t.Errorf("expected wasm magic bytes in decoded body, got %v", decodedWasm)
	}

	// PNG binary request
	eventPNG := APIGatewayV2HTTPRequest{
		RawPath:    "/games/cyber-leap/thumbnail.png",
		HTTPMethod: "GET",
	}
	payloadPNG, _ := json.Marshal(eventPNG)
	respPNG, err := InvokeHandler(router, payloadPNG)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if respPNG.StatusCode != http.StatusOK {
		t.Fatalf("respPNG.StatusCode = %d; want 200", respPNG.StatusCode)
	}
	if !respPNG.IsBase64Encoded {
		t.Errorf("expected IsBase64Encoded = true for PNG binary")
	}
}

func TestAdapter_QueryParametersTranslation(t *testing.T) {
	router := setupTestRouter()

	event := APIGatewayV2HTTPRequest{
		RawPath: "/api/leaderboard",
		QueryStringParameters: map[string]string{
			"game_id": "cyber-leap",
			"limit":   "2",
		},
		HTTPMethod: "GET",
	}

	payload, _ := json.Marshal(event)
	resp, err := InvokeHandler(router, payload)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("resp.StatusCode = %d; want 200 (body: %s)", resp.StatusCode, resp.Body)
	}
}

func TestAdapter_Status404Passthrough(t *testing.T) {
	router := setupTestRouter()

	event := APIGatewayV2HTTPRequest{
		RawPath:    "/api/unknown_lambda_route",
		HTTPMethod: "GET",
	}

	payload, _ := json.Marshal(event)
	resp, err := InvokeHandler(router, payload)
	if err != nil {
		t.Fatalf("InvokeHandler error: %v", err)
	}

	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 Not Found, got %d", resp.StatusCode)
	}
}

type mockTransport struct {
	roundTripFunc func(req *http.Request) (*http.Response, error)
}

func (m *mockTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return m.roundTripFunc(req)
}

func TestAdapter_PostResponseAndError(t *testing.T) {
	var postedURL string
	var postedBody string

	client := &http.Client{
		Transport: &mockTransport{
			roundTripFunc: func(req *http.Request) (*http.Response, error) {
				postedURL = req.URL.String()
				bodyBytes := make([]byte, req.ContentLength)
				if req.Body != nil {
					_, _ = req.Body.Read(bodyBytes)
				}
				postedBody = string(bodyBytes)
				return &http.Response{
					StatusCode: http.StatusAccepted,
					Body:       http.NoBody,
					Header:     make(http.Header),
				}, nil
			},
		},
	}

	// Test postResponse
	postResponse(client, "127.0.0.1:9001", "req-abc-123", APIGatewayV2HTTPResponse{
		StatusCode: http.StatusOK,
		Body:       `{"status":"ok"}`,
	})

	if !strings.Contains(postedURL, "/2018-06-01/runtime/invocation/req-abc-123/response") {
		t.Errorf("unexpected posted URL: %s", postedURL)
	}
	if !strings.Contains(postedBody, `"statusCode":200`) && !strings.Contains(postedBody, `"statusCode": 200`) {
		t.Errorf("unexpected posted body: %s", postedBody)
	}

	// Test postError
	postError(client, "127.0.0.1:9001", "req-xyz-789", http.ErrHandlerTimeout)
	if !strings.Contains(postedURL, "/2018-06-01/runtime/invocation/req-xyz-789/error") {
		t.Errorf("unexpected posted error URL: %s", postedURL)
	}
	if !strings.Contains(postedBody, "errorMessage") {
		t.Errorf("unexpected posted error body: %s", postedBody)
	}
}
