package api

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"gamegram/backend/internal/lambda"
	"gamegram/backend/internal/models"
	"gamegram/backend/internal/store"
	"gamegram/backend/static"
)

// TestChallenger_ConcurrentHTTPScoreSubmissionsAndReads fires concurrent HTTP requests
// to the full router middleware stack.
func TestChallenger_ConcurrentHTTPScoreSubmissionsAndReads(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	const numSubmissions = 200
	const numQueries = 200

	var wg sync.WaitGroup
	wg.Add(numSubmissions + numQueries)

	for i := 0; i < numSubmissions; i++ {
		go func(id int) {
			defer wg.Done()
			payload := fmt.Sprintf(`{"gameId":"cyber-leap","playerId":"http_user_%d","playerName":"HTTP User %d","score":%d}`, id, id, id*10)
			req := httptest.NewRequest(http.MethodPost, "/api/scores", strings.NewReader(payload))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != http.StatusCreated {
				t.Errorf("submission %d failed with code %d: %s", id, rec.Code, rec.Body.String())
			}
		}(i)
	}

	for i := 0; i < numQueries; i++ {
		go func(id int) {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodGet, "/api/leaderboard?gameId=cyber-leap&limit=10", nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != http.StatusOK {
				t.Errorf("query %d failed with code %d: %s", id, rec.Code, rec.Body.String())
			}
		}(i)
	}

	wg.Wait()
}

// TestChallenger_HTTPMethodEnforcement sweeps all endpoints with unsupported HTTP methods
// ensuring strict 405 Method Not Allowed responses.
func TestChallenger_HTTPMethodEnforcement(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	endpoints := []struct {
		path            string
		validMethod     string
		invalidMethods  []string
	}{
		{
			path:           "/health",
			validMethod:    http.MethodGet,
			invalidMethods: []string{http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodPatch},
		},
		{
			path:           "/api/games",
			validMethod:    http.MethodGet,
			invalidMethods: []string{http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodPatch},
		},
		{
			path:           "/api/games/cyber-leap",
			validMethod:    http.MethodGet,
			invalidMethods: []string{http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodPatch},
		},
		{
			path:           "/api/scores",
			validMethod:    http.MethodPost,
			invalidMethods: []string{http.MethodGet, http.MethodPut, http.MethodDelete, http.MethodPatch},
		},
		{
			path:           "/api/leaderboard",
			validMethod:    http.MethodGet,
			invalidMethods: []string{http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodPatch},
		},
	}

	for _, ep := range endpoints {
		for _, method := range ep.invalidMethods {
			t.Run(fmt.Sprintf("%s_%s", method, ep.path), func(t *testing.T) {
				req := httptest.NewRequest(method, ep.path, strings.NewReader(`{"dummy":"payload"}`))
				rec := httptest.NewRecorder()

				router.ServeHTTP(rec, req)

				if rec.Code != http.StatusMethodNotAllowed {
					t.Errorf("expected 405 for %s %s, got %d (body: %s)", method, ep.path, rec.Code, rec.Body.String())
				}

				// Verify JSON response
				var errResp models.ErrorResponse
				if err := json.Unmarshal(rec.Body.Bytes(), &errResp); err != nil {
					t.Errorf("expected valid JSON error response for %s %s: %v", method, ep.path, err)
				}
				if !strings.Contains(strings.ToLower(errResp.Error), "method not allowed") {
					t.Errorf("unexpected error message: %s", errResp.Error)
				}
			})
		}
	}
}

// TestChallenger_MalformedPayloadsStress tests edge case and invalid payloads on POST /api/scores.
func TestChallenger_MalformedPayloadsStress(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	cases := []struct {
		name           string
		body           string
		expectedStatus int
	}{
		{"empty body", "", http.StatusBadRequest},
		{"whitespace body", "   \n\t  ", http.StatusBadRequest},
		{"malformed json unclosed brace", `{"gameId":"cyber-leap"`, http.StatusBadRequest},
		{"malformed json random chars", `<<<not json>>>`, http.StatusBadRequest},
		{"json array instead of object", `[{"gameId":"cyber-leap"}]`, http.StatusBadRequest},
		{"json primitive number", `12345`, http.StatusBadRequest},
		{"json primitive string", `"just a string"`, http.StatusBadRequest},
		{"null body", `null`, http.StatusNotFound}, // unmarshals to empty struct, rejected as game not found (404)
		{"negative score float", `{"gameId":"cyber-leap","playerId":"p1","score":-0.01}`, http.StatusBadRequest},
		{"negative score large", `{"gameId":"cyber-leap","playerId":"p1","score":-999999}`, http.StatusBadRequest},
		{"empty player id", `{"gameId":"cyber-leap","playerId":"","score":100}`, http.StatusBadRequest},
		{"missing player id", `{"gameId":"cyber-leap","score":100}`, http.StatusBadRequest},
		{"unknown game id", `{"gameId":"nonexistent-cyber-leap","playerId":"p1","score":100}`, http.StatusNotFound},
		{"giant payload (100KB string)", fmt.Sprintf(`{"gameId":"cyber-leap","playerId":"p1","playerName":"%s","score":100}`, strings.Repeat("A", 100000)), http.StatusCreated},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/scores", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != tc.expectedStatus {
				t.Errorf("[%s] expected status %d, got %d (body: %s)", tc.name, tc.expectedStatus, rec.Code, rec.Body.String())
			}

			// Ensure content-type is always application/json
			ct := rec.Header().Get("Content-Type")
			if !strings.Contains(ct, "application/json") {
				t.Errorf("[%s] expected application/json content-type, got %s", tc.name, ct)
			}
		})
	}
}

// TestChallenger_PathTraversalAndSecurityProbing attacks static asset resolution via direct handler and router.
func TestChallenger_PathTraversalAndSecurityProbing(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")
	staticHandler := NewStaticHandler(static.GamesFS)

	// 1. Direct static handler traversal attacks -> must return 400 Bad Request
	directTraversals := []string{
		"/games/cyber-leap/../../etc/passwd",
		"/games/../cmd/server/main.go",
		"/games/cyber-leap/..",
		"/games/cyber-leap/../../../../../../etc/shadow",
		"/games/cyber-leap/%2e%2e/%2e%2e/internal/api/router.go",
	}
	for _, p := range directTraversals {
		req := httptest.NewRequest(http.MethodGet, p, nil)
		rec := httptest.NewRecorder()
		staticHandler.ServeHTTP(rec, req)

		if rec.Code != http.StatusBadRequest && rec.Code != http.StatusNotFound {
			t.Errorf("direct traversal %s: expected 400 or 404, got %d", p, rec.Code)
		}
	}

	// 2. Normal static asset resolution via router
	probes := []struct {
		targetPath     string
		expectedStatus int
	}{
		{"/games/cyber-leap/index.html", http.StatusOK},
		{"/games/cyber-leap/bridge.js", http.StatusOK},
		{"/games/cyber-leap/game.js", http.StatusOK},
		{"/games/cyber-leap/audio.js", http.StatusOK},
		{"/games/cyber-leap/style.css", http.StatusOK},
		{"/games/cyber-leap/game.wasm", http.StatusOK},
		{"/games/cyber-leap/thumbnail.png", http.StatusOK},
		{"/games/cyber-leap/", http.StatusOK},
		{"/games/cyber-leap", http.StatusOK},
		{"/games/tap-speed/", http.StatusOK},
		{"/games/memory-match/", http.StatusOK},
		{"/games/cyber-leap/secret_backup.env", http.StatusNotFound},
		{"/games/non-existent-game/", http.StatusNotFound},
	}

	for _, probe := range probes {
		t.Run(probe.targetPath, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, probe.targetPath, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != probe.expectedStatus {
				t.Errorf("probe %s: expected status %d, got %d", probe.targetPath, probe.expectedStatus, rec.Code)
			}

			// Security headers check on every response
			if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Errorf("probe %s: missing X-Content-Type-Options: nosniff", probe.targetPath)
			}
			if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
				t.Errorf("probe %s: missing Access-Control-Allow-Origin: *", probe.targetPath)
			}
		})
	}
}

// TestChallenger_CORSPreflightSweep validates OPTIONS preflight on API and static paths.
func TestChallenger_CORSPreflightSweep(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	routes := []string{
		"/health",
		"/api/games",
		"/api/games/cyber-leap",
		"/api/scores",
		"/api/leaderboard",
		"/games/cyber-leap/index.html",
		"/games/cyber-leap/game.wasm",
		"/any/arbitrary/path/preflight",
	}

	for _, path := range routes {
		t.Run(path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodOptions, path, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != http.StatusNoContent {
				t.Fatalf("expected 204 No Content for OPTIONS %s, got %d", path, rec.Code)
			}
			if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
				t.Errorf("expected Access-Control-Allow-Origin: *")
			}
			if !strings.Contains(rec.Header().Get("Access-Control-Allow-Methods"), "GET") {
				t.Errorf("expected GET in Access-Control-Allow-Methods")
			}
			if !strings.Contains(rec.Header().Get("Access-Control-Allow-Methods"), "POST") {
				t.Errorf("expected POST in Access-Control-Allow-Methods")
			}
			if !strings.Contains(rec.Header().Get("Access-Control-Allow-Headers"), "Content-Type") {
				t.Errorf("expected Content-Type in Access-Control-Allow-Headers")
			}
		})
	}
}

// TestChallenger_LambdaAdapterEndToEnd validates the full Lambda invocation pipeline.
func TestChallenger_LambdaAdapterEndToEnd(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "aws-lambda")

	// 1. Submit score through Lambda APIGatewayV2 event
	scoreSubPayload := `{"game_id":"cyber-leap","player_id":"lambda_p1","score":950}`
	eventScore := lambda.APIGatewayV2HTTPRequest{
		RawPath:    "/api/scores",
		HTTPMethod: "POST",
		Body:       scoreSubPayload,
		Headers: map[string]string{
			"content-type": "application/json",
		},
	}
	evBytes, _ := json.Marshal(eventScore)
	resp, err := lambda.InvokeHandler(router, evBytes)
	if err != nil {
		t.Fatalf("InvokeHandler failed: %v", err)
	}
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created from Lambda, got %d (body: %s)", resp.StatusCode, resp.Body)
	}

	// 2. Fetch Leaderboard via Lambda APIGatewayV2 event with query parameters
	eventLB := lambda.APIGatewayV2HTTPRequest{
		RawPath: "/api/leaderboard",
		QueryStringParameters: map[string]string{
			"game_id": "cyber-leap",
			"limit":   "5",
		},
		HTTPMethod: "GET",
	}
	evLBBytes, _ := json.Marshal(eventLB)
	respLB, err := lambda.InvokeHandler(router, evLBBytes)
	if err != nil {
		t.Fatalf("InvokeHandler failed for LB: %v", err)
	}
	if respLB.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK from Lambda LB, got %d (body: %s)", respLB.StatusCode, respLB.Body)
	}

	var lbResp models.LeaderboardResponse
	if err := json.Unmarshal([]byte(respLB.Body), &lbResp); err != nil {
		t.Fatalf("failed to decode LB response body: %v", err)
	}
	if len(lbResp.Leaderboard) != 1 || lbResp.Leaderboard[0].Score != 950 {
		t.Fatalf("unexpected LB contents: %+v", lbResp)
	}

	// 3. Request WASM binary file via Lambda event and verify Base64 encoding
	eventWasm := lambda.APIGatewayV2HTTPRequest{
		RawPath:    "/games/cyber-leap/game.wasm",
		HTTPMethod: "GET",
	}
	evWasmBytes, _ := json.Marshal(eventWasm)
	respWasm, err := lambda.InvokeHandler(router, evWasmBytes)
	if err != nil {
		t.Fatalf("InvokeHandler failed for WASM: %v", err)
	}
	if !respWasm.IsBase64Encoded {
		t.Fatalf("WASM response must have IsBase64Encoded = true")
	}
	rawWasm, err := base64.StdEncoding.DecodeString(respWasm.Body)
	if err != nil {
		t.Fatalf("failed to decode base64 wasm: %v", err)
	}
	if len(rawWasm) < 4 || rawWasm[0] != 0x00 || string(rawWasm[1:4]) != "asm" {
		t.Fatalf("invalid WASM magic bytes in returned binary")
	}

	// 4. Request PNG binary file via Lambda event and verify Base64 encoding
	eventPNG := lambda.APIGatewayV2HTTPRequest{
		RawPath:    "/games/cyber-leap/thumbnail.png",
		HTTPMethod: "GET",
	}
	evPNGBytes, _ := json.Marshal(eventPNG)
	respPNG, err := lambda.InvokeHandler(router, evPNGBytes)
	if err != nil {
		t.Fatalf("InvokeHandler failed for PNG: %v", err)
	}
	if !respPNG.IsBase64Encoded {
		t.Fatalf("PNG response must have IsBase64Encoded = true")
	}
	rawPNG, err := base64.StdEncoding.DecodeString(respPNG.Body)
	if err != nil {
		t.Fatalf("failed to decode base64 png: %v", err)
	}
	// PNG magic header: 0x89 'P' 'N' 'G'
	if len(rawPNG) < 8 || rawPNG[0] != 0x89 || string(rawPNG[1:4]) != "PNG" {
		t.Fatalf("invalid PNG header bytes in returned binary")
	}

	// 5. Test invalid JSON Lambda event payload -> error handling
	respErr, err := lambda.InvokeHandler(router, []byte("{invalid-lambda-json}"))
	if err == nil {
		t.Fatalf("expected error from invalid json lambda payload")
	}
	if respErr.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid lambda event payload, got %d", respErr.StatusCode)
	}
}

// TestChallenger_CrossPlatformJSONKeys validates that mixed snake_case and camelCase payloads work identically.
func TestChallenger_CrossPlatformJSONKeys(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	// Payload with mixed naming conventions from iOS Swift / JS
	mixedPayload := `{
		"gameId": "cyber-leap",
		"player_id": "usr_cross_platform",
		"playerName": "CrossPlatformGamer",
		"score": 888,
		"sessionId": "sess_xyz",
		"metadata": { "platform": "iOS", "version": "17.4" }
	}`

	req := httptest.NewRequest(http.MethodPost, "/api/scores", strings.NewReader(mixedPayload))
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for mixed JSON keys, got %d (body: %s)", rec.Code, rec.Body.String())
	}

	var resp models.ScoreResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse response: %v", err)
	}
	if resp.GameID != "cyber-leap" || resp.PlayerID != "usr_cross_platform" || resp.PlayerName != "CrossPlatformGamer" || resp.Score != 888 {
		t.Fatalf("unexpected fields decoded in ScoreResponse: %+v", resp)
	}
}

// TestChallenger_HealthEndpointProperties checks health response payload accuracy.
func TestChallenger_HealthEndpointProperties(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "aws-lambda")

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	var hResp models.HealthResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &hResp); err != nil {
		t.Fatalf("failed to unmarshal health response: %v", err)
	}

	if hResp.Status != "ok" {
		t.Errorf("expected status 'ok', got '%s'", hResp.Status)
	}
	if hResp.Environment != "aws-lambda" {
		t.Errorf("expected environment 'aws-lambda', got '%s'", hResp.Environment)
	}
	if hResp.GamesCount != 8 {
		t.Errorf("expected 8 games count, got %d", hResp.GamesCount)
	}
	if hResp.Version != "1.0.0" {
		t.Errorf("expected version 1.0.0, got %s", hResp.Version)
	}
}

// TestChallenger_RawBodyReaderHandling verifies handling when reader returns early EOF or chunked data.
func TestChallenger_RawBodyReaderHandling(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	// Chunked / multi-read test
	pr, pw := io.Pipe()
	go func() {
		_, _ = pw.Write([]byte(`{"gameId":"cyber-leap",`))
		_, _ = pw.Write([]byte(`"playerId":"chunked_user",`))
		_, _ = pw.Write([]byte(`"score":555}`))
		_ = pw.Close()
	}()

	req := httptest.NewRequest(http.MethodPost, "/api/scores", pr)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created from streamed body, got %d", rec.Code)
	}
}
