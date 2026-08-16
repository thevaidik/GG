package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"gamegram/backend/internal/models"
	"gamegram/backend/internal/store"
)

func setupTestHandler() (*Handler, *store.Store) {
	s := store.NewStore()
	h := NewHandler(s, "standalone")
	return h, s
}

func TestHandler_HandleHealth(t *testing.T) {
	h, _ := setupTestHandler()

	// GET /health
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	h.HandleHealth(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec.Code)
	}

	var resp models.HealthResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if resp.Status != "ok" {
		t.Errorf("resp.Status = %s; want 'ok'", resp.Status)
	}
	if resp.Version != "1.0.0" {
		t.Errorf("resp.Version = %s; want '1.0.0'", resp.Version)
	}
	if resp.GamesCount != 8 {
		t.Errorf("resp.GamesCount = %d; want 8", resp.GamesCount)
	}

	// POST /health -> 405
	reqPost := httptest.NewRequest(http.MethodPost, "/health", nil)
	recPost := httptest.NewRecorder()
	h.HandleHealth(recPost, reqPost)
	if recPost.Code != http.StatusMethodNotAllowed {
		t.Errorf("expected 405 Method Not Allowed on POST, got %d", recPost.Code)
	}
}

func TestHandler_HandleGetGames(t *testing.T) {
	h, _ := setupTestHandler()

	req := httptest.NewRequest(http.MethodGet, "/api/games", nil)
	rec := httptest.NewRecorder()
	h.HandleGetGames(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec.Code)
	}

	var resp models.GamesResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if resp.Total != 8 {
		t.Errorf("resp.Total = %d; want 8", resp.Total)
	}
	if len(resp.Games) != 8 {
		t.Errorf("len(resp.Games) = %d; want 8", len(resp.Games))
	}
}

func TestHandler_HandleGetGameDetail(t *testing.T) {
	h, _ := setupTestHandler()

	// Found
	req := httptest.NewRequest(http.MethodGet, "/api/games/cyber-leap", nil)
	req.SetPathValue("id", "cyber-leap")
	rec := httptest.NewRecorder()
	h.HandleGetGameDetail(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec.Code)
	}

	var game models.Game
	if err := json.Unmarshal(rec.Body.Bytes(), &game); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if game.ID != "cyber-leap" {
		t.Errorf("game.ID = %s; want 'cyber-leap'", game.ID)
	}

	// Not Found
	reqNF := httptest.NewRequest(http.MethodGet, "/api/games/unknown", nil)
	reqNF.SetPathValue("id", "unknown")
	recNF := httptest.NewRecorder()
	h.HandleGetGameDetail(recNF, reqNF)

	if recNF.Code != http.StatusNotFound {
		t.Fatalf("expected 404 Not Found, got %d", recNF.Code)
	}
}

func TestHandler_HandleSubmitScore(t *testing.T) {
	h, _ := setupTestHandler()

	// Valid submission
	payload := []byte(`{"game_id": "cyber-leap", "player_id": "p1", "player_name": "Alice", "score": 350}`)
	req := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader(payload))
	rec := httptest.NewRecorder()
	h.HandleSubmitScore(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d (body: %s)", rec.Code, rec.Body.String())
	}

	var resp models.ScoreResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if resp.Status != "success" || resp.Rank != 1 || !resp.IsHighScore {
		t.Errorf("unexpected response: %+v", resp)
	}

	// Empty body -> 400
	reqEmpty := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader([]byte("")))
	recEmpty := httptest.NewRecorder()
	h.HandleSubmitScore(recEmpty, reqEmpty)
	if recEmpty.Code != http.StatusBadRequest {
		t.Errorf("expected 400 Bad Request on empty body, got %d", recEmpty.Code)
	}

	// Bad JSON -> 400
	reqBadJSON := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader([]byte("{bad-json}")))
	recBadJSON := httptest.NewRecorder()
	h.HandleSubmitScore(recBadJSON, reqBadJSON)
	if recBadJSON.Code != http.StatusBadRequest {
		t.Errorf("expected 400 Bad Request on invalid JSON, got %d", recBadJSON.Code)
	}

	// Negative score -> 400
	reqNeg := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader([]byte(`{"game_id": "cyber-leap", "player_id": "p1", "score": -5}`)))
	recNeg := httptest.NewRecorder()
	h.HandleSubmitScore(recNeg, reqNeg)
	if recNeg.Code != http.StatusBadRequest {
		t.Errorf("expected 400 Bad Request on negative score, got %d", recNeg.Code)
	}

	// Missing player_id -> 400
	reqNoPlayer := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader([]byte(`{"game_id": "cyber-leap", "score": 100}`)))
	recNoPlayer := httptest.NewRecorder()
	h.HandleSubmitScore(recNoPlayer, reqNoPlayer)
	if recNoPlayer.Code != http.StatusBadRequest {
		t.Errorf("expected 400 Bad Request on missing player_id, got %d", recNoPlayer.Code)
	}

	// Unknown game -> 404
	reqUnknown := httptest.NewRequest(http.MethodPost, "/api/scores", bytes.NewReader([]byte(`{"game_id": "unknown", "player_id": "p1", "score": 100}`)))
	recUnknown := httptest.NewRecorder()
	h.HandleSubmitScore(recUnknown, reqUnknown)
	if recUnknown.Code != http.StatusNotFound {
		t.Errorf("expected 404 Not Found on unknown game_id, got %d", recUnknown.Code)
	}
}

func TestHandler_HandleGetLeaderboard(t *testing.T) {
	h, s := setupTestHandler()

	_, _ = s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p1", Score: 100})
	_, _ = s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p2", Score: 200})

	// Valid query
	req := httptest.NewRequest(http.MethodGet, "/api/leaderboard?game_id=cyber-leap&limit=5", nil)
	rec := httptest.NewRecorder()
	h.HandleGetLeaderboard(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec.Code)
	}

	var resp models.LeaderboardResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if len(resp.Leaderboard) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(resp.Leaderboard))
	}
	if resp.Leaderboard[0].Score != 200 {
		t.Errorf("first entry score = %v; want 200", resp.Leaderboard[0].Score)
	}

	// Missing game_id -> 400
	reqNoGame := httptest.NewRequest(http.MethodGet, "/api/leaderboard", nil)
	recNoGame := httptest.NewRecorder()
	h.HandleGetLeaderboard(recNoGame, reqNoGame)
	if recNoGame.Code != http.StatusBadRequest {
		t.Errorf("expected 400 Bad Request on missing game_id, got %d", recNoGame.Code)
	}

	// Unknown game -> 404
	reqUnknown := httptest.NewRequest(http.MethodGet, "/api/leaderboard?game_id=unknown", nil)
	recUnknown := httptest.NewRecorder()
	h.HandleGetLeaderboard(recUnknown, reqUnknown)
	if recUnknown.Code != http.StatusNotFound {
		t.Errorf("expected 404 Not Found on unknown game_id, got %d", recUnknown.Code)
	}
}
