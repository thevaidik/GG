package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"gamegram/backend/internal/models"
	"gamegram/backend/internal/store"
)

// Handler holds dependencies for REST API request handling.
type Handler struct {
	store       *store.Store
	startTime   time.Time
	environment string
}

// NewHandler creates a new Handler with initialized store and environment configuration.
func NewHandler(s *store.Store, environment string) *Handler {
	if environment == "" {
		environment = "standalone"
	}
	return &Handler{
		store:       s,
		startTime:   time.Now(),
		environment: environment,
	}
}

// writeJSON writes status code, content-type, and encoded JSON payload.
func writeJSON(w http.ResponseWriter, statusCode int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(data)
}

// writeError writes standard error JSON payload.
func writeError(w http.ResponseWriter, statusCode int, message string, extra ...map[string]any) {
	resp := map[string]any{
		"error": message,
	}
	if len(extra) > 0 {
		for k, v := range extra[0] {
			resp[k] = v
		}
	}
	writeJSON(w, statusCode, resp)
}

// HandleHealth responds with system status, version, and environment information.
func (h *Handler) HandleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method Not Allowed")
		return
	}

	uptime := int64(time.Since(h.startTime).Seconds())
	resp := models.HealthResponse{
		Status:        "ok",
		Version:       "1.0.0",
		Environment:   h.environment,
		GamesCount:    h.store.GamesCount(),
		UptimeSeconds: uptime,
		Timestamp:     time.Now().UTC().Format(time.RFC3339),
	}
	writeJSON(w, http.StatusOK, resp)
}

// HandleGetGames returns the catalogue of available mini-games.
func (h *Handler) HandleGetGames(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method Not Allowed")
		return
	}

	games := h.store.GetAllGames()
	resp := models.GamesResponse{
		Games: games,
		Total: len(games),
	}
	writeJSON(w, http.StatusOK, resp)
}

// HandleGetGameDetail returns detailed metadata for a single mini-game.
func (h *Handler) HandleGetGameDetail(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method Not Allowed")
		return
	}

	gameID := r.PathValue("id")
	if gameID == "" {
		gameID = strings.TrimPrefix(r.URL.Path, "/api/games/")
	}
	gameID = strings.Trim(gameID, "/")

	game, ok := h.store.GetGame(gameID)
	if !ok {
		writeError(w, http.StatusNotFound, "game not found", map[string]any{
			"game_id": gameID,
		})
		return
	}

	writeJSON(w, http.StatusOK, game)
}

// HandleSubmitScore handles score submissions, validates fields, and returns updated rank.
func (h *Handler) HandleSubmitScore(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method Not Allowed")
		return
	}

	body, err := io.ReadAll(r.Body)
	if err != nil || len(body) == 0 {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var submission models.ScoreSubmission
	if err := json.Unmarshal(body, &submission); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json request body")
		return
	}

	res, err := h.store.SubmitScore(submission)
	if err != nil {
		if err == store.ErrGameNotFound {
			writeError(w, http.StatusNotFound, "game not found", map[string]any{
				"game_id": submission.GameID,
			})
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, res)
}

// HandleGetLeaderboard returns the sorted high scores for a requested game.
func (h *Handler) HandleGetLeaderboard(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method Not Allowed")
		return
	}

	query := r.URL.Query()
	gameID := query.Get("game_id")
	if gameID == "" {
		gameID = query.Get("gameId")
	}

	if gameID == "" {
		writeError(w, http.StatusBadRequest, "game_id query param is required")
		return
	}

	limit := 10
	if limitStr := query.Get("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil {
			limit = l
		}
	}

	res, err := h.store.GetLeaderboard(gameID, limit)
	if err != nil {
		if err == store.ErrGameNotFound {
			writeError(w, http.StatusNotFound, "game not found", map[string]any{
				"game_id": gameID,
			})
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, res)
}
