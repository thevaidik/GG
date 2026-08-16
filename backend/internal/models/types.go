package models

import (
	"encoding/json"
	"strings"
)

// Game represents mini-game metadata in the GameGram platform.
type Game struct {
	ID           string   `json:"id"`
	Title        string   `json:"title"`
	Description  string   `json:"description"`
	Version      string   `json:"version"`
	EntryPoint   string   `json:"entry_point"`
	URL          string   `json:"url,omitempty"`
	ThumbnailURL string   `json:"thumbnail_url"`
	Category     string   `json:"category"`
	Orientation  string   `json:"orientation"`
	AspectRatio  string   `json:"aspect_ratio"`
	Author       string   `json:"author"`
	Tags         []string `json:"tags"`
	CreatedAt    string   `json:"created_at"`
}

// GamesResponse wraps a list of games with total count.
type GamesResponse struct {
	Games []Game `json:"games"`
	Total int    `json:"total"`
}

// ScoreSubmission represents the payload sent by clients when submitting a score.
type ScoreSubmission struct {
	GameID     string                 `json:"game_id"`
	PlayerID   string                 `json:"player_id"`
	PlayerName string                 `json:"player_name"`
	Score      float64                `json:"score"`
	SessionID  string                 `json:"session_id,omitempty"`
	Metadata   map[string]interface{} `json:"metadata,omitempty"`
}

// UnmarshalJSON implements custom JSON unmarshaling to seamlessly handle both
// snake_case and camelCase field names across various client platforms.
func (s *ScoreSubmission) UnmarshalJSON(data []byte) error {
	var raw map[string]interface{}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}

	for k, v := range raw {
		normalizedKey := strings.ToLower(strings.ReplaceAll(k, "_", ""))
		switch normalizedKey {
		case "gameid":
			if str, ok := v.(string); ok {
				s.GameID = str
			}
		case "playerid":
			if str, ok := v.(string); ok {
				s.PlayerID = str
			}
		case "playername", "player":
			if str, ok := v.(string); ok {
				s.PlayerName = str
			}
		case "score":
			switch num := v.(type) {
			case float64:
				s.Score = num
			case int:
				s.Score = float64(num)
			}
		case "sessionid":
			if str, ok := v.(string); ok {
				s.SessionID = str
			}
		case "metadata":
			if m, ok := v.(map[string]interface{}); ok {
				s.Metadata = m
			}
		}
	}
	return nil
}

// ScoreEntry represents a recorded score within the in-memory store.
type ScoreEntry struct {
	ScoreID     string                 `json:"score_id"`
	GameID      string                 `json:"game_id"`
	PlayerID    string                 `json:"player_id"`
	PlayerName  string                 `json:"player_name"`
	Score       float64                `json:"score"`
	Rank        int                    `json:"rank"`
	IsHighScore bool                   `json:"is_high_score"`
	SessionID   string                 `json:"session_id,omitempty"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
	SubmittedAt string                 `json:"submitted_at"`
}

// ScoreResponse represents the JSON response returned upon successful score submission.
type ScoreResponse struct {
	Status      string  `json:"status"`
	ScoreID     string  `json:"score_id"`
	GameID      string  `json:"game_id"`
	PlayerID    string  `json:"player_id"`
	PlayerName  string  `json:"player_name"`
	Score       float64 `json:"score"`
	Rank        int     `json:"rank"`
	IsHighScore bool    `json:"is_high_score"`
	SubmittedAt string  `json:"submitted_at"`
}

// LeaderboardEntry represents a single rank item in the leaderboard.
type LeaderboardEntry struct {
	Rank        int     `json:"rank"`
	ScoreID     string  `json:"score_id"`
	PlayerID    string  `json:"player_id"`
	PlayerName  string  `json:"player_name"`
	Score       float64 `json:"score"`
	SubmittedAt string  `json:"submitted_at"`
}

// LeaderboardResponse represents the response containing top scores for a game.
type LeaderboardResponse struct {
	GameID       string             `json:"game_id"`
	Leaderboard  []LeaderboardEntry `json:"leaderboard"`
	TotalEntries int                `json:"total_entries"`
}

// HealthResponse represents server health and runtime metadata.
type HealthResponse struct {
	Status        string `json:"status"`
	Version       string `json:"version"`
	Environment   string `json:"environment"`
	GamesCount    int    `json:"games_count"`
	UptimeSeconds int64  `json:"uptime_seconds"`
	Timestamp     string `json:"timestamp"`
}

// ErrorResponse represents standard error payload across all endpoints.
type ErrorResponse struct {
	Error   string `json:"error"`
	GameID  string `json:"game_id,omitempty"`
	Path    string `json:"path,omitempty"`
	Details string `json:"details,omitempty"`
}
