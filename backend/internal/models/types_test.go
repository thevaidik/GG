package models

import (
	"encoding/json"
	"testing"
)

func TestScoreSubmission_UnmarshalJSON(t *testing.T) {
	// Test snake_case
	snakeJSON := `{"game_id":"cyber-leap","player_id":"p1","player_name":"Alice","score":500,"session_id":"s1","metadata":{"combo":5}}`
	var s1 ScoreSubmission
	if err := json.Unmarshal([]byte(snakeJSON), &s1); err != nil {
		t.Fatalf("failed to unmarshal snake_case JSON: %v", err)
	}
	if s1.GameID != "cyber-leap" || s1.PlayerID != "p1" || s1.PlayerName != "Alice" || s1.Score != 500 || s1.SessionID != "s1" {
		t.Errorf("unexpected unmarshaled snake_case struct: %+v", s1)
	}

	// Test camelCase
	camelJSON := `{"gameId":"tap-speed","playerId":"p2","playerName":"Bob","score":120,"sessionId":"s2"}`
	var s2 ScoreSubmission
	if err := json.Unmarshal([]byte(camelJSON), &s2); err != nil {
		t.Fatalf("failed to unmarshal camelCase JSON: %v", err)
	}
	if s2.GameID != "tap-speed" || s2.PlayerID != "p2" || s2.PlayerName != "Bob" || s2.Score != 120 || s2.SessionID != "s2" {
		t.Errorf("unexpected unmarshaled camelCase struct: %+v", s2)
	}

	// Test int score
	intScoreJSON := `{"gameId":"memory-match","playerId":"p3","score":99}`
	var s3 ScoreSubmission
	if err := json.Unmarshal([]byte(intScoreJSON), &s3); err != nil {
		t.Fatalf("failed to unmarshal int score JSON: %v", err)
	}
	if s3.Score != 99 {
		t.Errorf("s3.Score = %v; want 99", s3.Score)
	}
}
