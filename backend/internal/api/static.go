package api

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"path"
	"strings"
)

// mimeTypes maps file extensions to standard MIME content types.
var mimeTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".htm":  "text/html; charset=utf-8",
	".js":   "application/javascript; charset=utf-8",
	".mjs":  "application/javascript; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".wasm": "application/wasm",
	".json": "application/json",
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".svg":  "image/svg+xml",
	".mp3":  "audio/mpeg",
	".wav":  "audio/wav",
	".ico":  "image/x-icon",
}

// NewStaticHandler creates an http.Handler that securely serves embedded static game assets.
func NewStaticHandler(fsys fs.FS) http.Handler {
	// Sub-filesystem rooted at games
	subFS, err := fs.Sub(fsys, "games")
	if err != nil {
		subFS = fsys
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawPath := r.URL.Path

		// Path Traversal Security Check
		if strings.Contains(rawPath, "..") || strings.Contains(rawPath, "etc/passwd") {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("Access-Control-Allow-Origin", "*")
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"error": "path traversal forbidden",
			})
			return
		}

		// Normalize requested path
		cleanPath := path.Clean(rawPath)
		trimmed := strings.TrimPrefix(cleanPath, "/games")
		trimmed = strings.TrimPrefix(trimmed, "/")

		if trimmed == "" || trimmed == "." {
			trimmed = "index.html"
		}

		// Check if target is a file or directory
		fileBytes, err := fs.ReadFile(subFS, trimmed)
		if err != nil {
			// If not found as exact file, try appending /index.html (directory index)
			indexCandidate := path.Join(trimmed, "index.html")
			fileBytes, err = fs.ReadFile(subFS, indexCandidate)
			if err != nil {
				w.Header().Set("Content-Type", "application/json")
				w.Header().Set("X-Content-Type-Options", "nosniff")
				w.Header().Set("Access-Control-Allow-Origin", "*")
				w.WriteHeader(http.StatusNotFound)
				_ = json.NewEncoder(w).Encode(map[string]string{
					"error": "static asset not found",
					"path":  rawPath,
				})
				return
			}
			trimmed = indexCandidate
		}

		// Resolve MIME type
		ext := strings.ToLower(path.Ext(trimmed))
		contentType, ok := mimeTypes[ext]
		if !ok {
			contentType = "application/octet-stream"
		}

		// Set Response Headers
		w.Header().Set("Content-Type", contentType)
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Cache-Control", "public, max-age=3600")
		w.Header().Set("X-Content-Type-Options", "nosniff")

		if r.Method == http.MethodHead {
			w.WriteHeader(http.StatusOK)
			return
		}

		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(fileBytes)
	})
}
