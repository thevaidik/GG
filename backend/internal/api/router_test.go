package api

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"gamegram/backend/internal/store"
	"gamegram/backend/static"
)

func TestRouter_CORSPreflight(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	req := httptest.NewRequest(http.MethodOptions, "/api/games", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("expected 204 No Content, got %d", rec.Code)
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("expected Access-Control-Allow-Origin: *")
	}
	if !strings.Contains(rec.Header().Get("Access-Control-Allow-Methods"), "GET") {
		t.Errorf("expected GET in Access-Control-Allow-Methods")
	}
}

func TestRouter_SecurityHeaders(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec.Code)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("expected X-Content-Type-Options: nosniff")
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("expected Access-Control-Allow-Origin: *")
	}
}

func TestRouter_NotFoundRoute(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	req := httptest.NewRequest(http.MethodGet, "/api/nonexistent_route_404", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 Not Found, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"error":"not found"`) && !strings.Contains(rec.Body.String(), `"error": "not found"`) {
		t.Errorf("expected not found error in body, got %s", rec.Body.String())
	}
}

func TestRouter_MethodNotAllowed(t *testing.T) {
	s := store.NewStore()
	router := NewRouter(s, static.GamesFS, "standalone")

	req := httptest.NewRequest(http.MethodPost, "/health", bytes.NewReader([]byte("{}")))
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405 Method Not Allowed, got %d", rec.Code)
	}
}

func TestRouter_PanicRecovery(t *testing.T) {
	panickingHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("simulated critical runtime failure")
	})

	recoveredHandler := PanicRecoveryMiddleware(panickingHandler)

	req := httptest.NewRequest(http.MethodGet, "/panic", nil)
	rec := httptest.NewRecorder()

	recoveredHandler.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 Internal Server Error, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "internal server error") {
		t.Errorf("expected error JSON in body, got %s", rec.Body.String())
	}
}
