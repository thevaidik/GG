package api

import (
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"runtime/debug"

	"gamegram/backend/internal/store"
)

// PanicRecoveryMiddleware catches any panic in downstream handlers and returns 500 JSON.
func PanicRecoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("PANIC recovered in HTTP handler: %v\nStack:\n%s", rec, string(debug.Stack()))
				writeError(w, http.StatusInternalServerError, "internal server error", map[string]any{
					"details": fmt.Sprintf("%v", rec),
				})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// SecurityAndCORSMiddleware applies CORS headers, nosniff directives, and intercepts OPTIONS preflight.
func SecurityAndCORSMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS, HEAD")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Client-Platform")
		w.Header().Set("Access-Control-Max-Age", "86400")
		w.Header().Set("X-Content-Type-Options", "nosniff")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// NewRouter constructs and configures the ServeMux and middleware chain for GameGram.
func NewRouter(s *store.Store, fsys fs.FS, environment string) http.Handler {
	handler := NewHandler(s, environment)
	staticHandler := NewStaticHandler(fsys)

	mux := http.NewServeMux()

	// REST API Routes
	mux.HandleFunc("/health", handler.HandleHealth)
	mux.HandleFunc("/api/games", handler.HandleGetGames)
	mux.HandleFunc("/api/games/{id}", handler.HandleGetGameDetail)
	mux.HandleFunc("/api/scores", handler.HandleSubmitScore)
	mux.HandleFunc("/api/leaderboard", handler.HandleGetLeaderboard)

	// Static Assets Route
	mux.Handle("/games/", staticHandler)

	// Custom 404 Catch-All Handler
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "not found", map[string]any{
			"path": r.URL.Path,
		})
	})

	// Wrap in middleware chain (Outer -> Inner: PanicRecovery -> SecurityAndCORS -> Mux)
	return PanicRecoveryMiddleware(SecurityAndCORSMiddleware(mux))
}
