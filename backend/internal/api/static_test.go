package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"gamegram/backend/static"
)

func TestStatic_IndexHtml(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodGet, "/games/cyber-leap/", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", rec.Code)
	}

	contentType := rec.Header().Get("Content-Type")
	if !strings.Contains(contentType, "text/html") {
		t.Errorf("Content-Type = %s; want text/html", contentType)
	}

	body := rec.Body.String()
	if !strings.Contains(body, "<canvas") {
		t.Errorf("expected body to contain '<canvas', got %s", body)
	}
}

func TestStatic_DirectoryWithoutTrailingSlash(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodGet, "/games/cyber-leap", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", rec.Code)
	}

	contentType := rec.Header().Get("Content-Type")
	if !strings.Contains(contentType, "text/html") {
		t.Errorf("Content-Type = %s; want text/html", contentType)
	}
}

func TestStatic_MimeTypes(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	tests := []struct {
		path            string
		expectedMime    string
		expectedStatus  int
	}{
		{"/games/cyber-leap/game.js", "application/javascript", http.StatusOK},
		{"/games/cyber-leap/bridge.js", "application/javascript", http.StatusOK},
		{"/games/cyber-leap/audio.js", "application/javascript", http.StatusOK},
		{"/games/cyber-leap/style.css", "text/css", http.StatusOK},
		{"/games/cyber-leap/game.wasm", "application/wasm", http.StatusOK},
		{"/games/cyber-leap/thumbnail.png", "image/png", http.StatusOK},
	}

	for _, tt := range tests {
		req := httptest.NewRequest(http.MethodGet, tt.path, nil)
		rec := httptest.NewRecorder()

		handler.ServeHTTP(rec, req)

		if rec.Code != tt.expectedStatus {
			t.Errorf("path %s: status = %d; want %d", tt.path, rec.Code, tt.expectedStatus)
		}

		contentType := rec.Header().Get("Content-Type")
		if !strings.Contains(contentType, tt.expectedMime) {
			t.Errorf("path %s: Content-Type = %s; want %s", tt.path, contentType, tt.expectedMime)
		}
	}
}

func TestStatic_Headers(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodGet, "/games/cyber-leap/style.css", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("expected Access-Control-Allow-Origin: *")
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("expected X-Content-Type-Options: nosniff")
	}
	if !strings.Contains(rec.Header().Get("Cache-Control"), "public") {
		t.Errorf("expected public Cache-Control header")
	}
}

func TestStatic_HeadRequest(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodHead, "/games/cyber-leap/index.html", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", rec.Code)
	}
	if rec.Body.Len() != 0 {
		t.Errorf("expected empty body on HEAD, got %d bytes", rec.Body.Len())
	}
}

func TestStatic_NotFound(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodGet, "/games/cyber-leap/nonexistent.png", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "static asset not found") {
		t.Errorf("expected error message in body, got %s", rec.Body.String())
	}
}

func TestStatic_PathTraversalDefense(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	traversalPaths := []string{
		"/games/cyber-leap/../../etc/passwd",
		"/games/../etc/passwd",
		"/games/..",
	}

	for _, p := range traversalPaths {
		req := httptest.NewRequest(http.MethodGet, p, nil)
		rec := httptest.NewRecorder()

		handler.ServeHTTP(rec, req)

		if rec.Code != http.StatusBadRequest && rec.Code != http.StatusNotFound {
			t.Errorf("path %s: expected 400 or 404, got %d", p, rec.Code)
		}
	}
}

func TestStatic_CaseSensitivity(t *testing.T) {
	handler := NewStaticHandler(static.GamesFS)

	req := httptest.NewRequest(http.MethodGet, "/games/CYBER-LEAP/index.html", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for case-mismatched path, got %d", rec.Code)
	}
}
