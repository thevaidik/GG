/**
 * GameGram Wire Protocol & Schema Validator
 * 
 * Validates message envelopes, REST API schemas, Lambda event payloads,
 * and Swift model contracts with zero external dependencies.
 */

'use strict';

const assert = require('node:assert');

class ProtocolValidator {
  /**
   * Validates standard GameGram Bridge JSON wire envelope
   */
  static validateBridgeEnvelope(msg) {
    assert(msg && typeof msg === 'object', 'Message must be a non-null object');
    assert(typeof msg.type === 'string' && msg.type.length > 0, 'Envelope must contain a non-empty string "type"');
    assert(typeof msg.gameId === 'string' && msg.gameId.length > 0, 'Envelope must contain a non-empty string "gameId"');
    assert(typeof msg.version === 'string' && /^\d+\.\d+\.\d+$/.test(msg.version), 'Envelope "version" must follow semver format');
    assert(typeof msg.timestamp === 'number' && Number.isFinite(msg.timestamp) && msg.timestamp > 0, 'Envelope "timestamp" must be a positive finite number');
    assert(msg.payload && typeof msg.payload === 'object', 'Envelope "payload" must be an object');
    return true;
  }

  /**
   * Validates 'ready' event payload
   */
  static validateReadyPayload(payload) {
    assert(payload && typeof payload === 'object', 'Ready payload must be an object');
    assert(typeof payload.title === 'string' && payload.title.length > 0, 'Ready payload must contain a title');
    if (payload.version !== undefined) {
      assert(typeof payload.version === 'string', 'Ready payload version must be a string');
    }
    assert(typeof payload.aspectRatio === 'string' && /^\d+:\d+$/.test(payload.aspectRatio), 'Ready payload aspectRatio must match "9:16" format');
    assert(Array.isArray(payload.capabilities), 'Ready payload capabilities must be an array');
    assert(typeof payload.initialScore === 'number', 'Ready payload initialScore must be a number');
    return true;
  }

  /**
   * Validates 'scoreUpdate' event payload
   */
  static validateScoreUpdatePayload(payload) {
    assert(payload && typeof payload === 'object', 'ScoreUpdate payload must be an object');
    assert(typeof payload.score === 'number' && Number.isFinite(payload.score) && payload.score >= 0, 'ScoreUpdate score must be a non-negative finite number');
    if (payload.increment !== undefined) {
      assert(typeof payload.increment === 'number' && payload.increment >= 0, 'ScoreUpdate increment must be a non-negative number');
    }
    if (payload.combo !== undefined) {
      assert(typeof payload.combo === 'number' && payload.combo >= 0, 'ScoreUpdate combo must be a non-negative number');
    }
    if (payload.multiplier !== undefined) {
      assert(typeof payload.multiplier === 'number' && payload.multiplier >= 0, 'ScoreUpdate multiplier must be a non-negative number');
    }
    return true;
  }

  /**
   * Validates 'gameOver' event payload
   */
  static validateGameOverPayload(payload) {
    assert(payload && typeof payload === 'object', 'GameOver payload must be an object');
    assert(typeof payload.finalScore === 'number' && Number.isFinite(payload.finalScore) && payload.finalScore >= 0, 'GameOver finalScore must be a non-negative number');
    if (payload.highScore !== undefined) {
      assert(typeof payload.highScore === 'number' && payload.highScore >= 0, 'GameOver highScore must be a non-negative number');
    }
    if (payload.durationSeconds !== undefined) {
      assert(typeof payload.durationSeconds === 'number' && payload.durationSeconds >= 0, 'GameOver durationSeconds must be a non-negative number');
    }
    if (payload.stats !== undefined) {
      assert(typeof payload.stats === 'object', 'GameOver stats must be an object');
    }
    return true;
  }

  /**
   * Validates 'haptic' event payload
   */
  static validateHapticPayload(payload) {
    assert(payload && typeof payload === 'object', 'Haptic payload must be an object');
    const validStyles = ['light', 'medium', 'heavy', 'success', 'warning', 'error', 'selection'];
    assert(validStyles.includes(payload.style), `Haptic style must be one of: ${validStyles.join(', ')}`);
    return true;
  }

  /**
   * Validates 'requestAudio' event payload
   */
  static validateAudioPayload(payload) {
    assert(payload && typeof payload === 'object', 'Audio payload must be an object');
    assert(typeof payload.sound === 'string' && payload.sound.length > 0, 'Audio sound name must be a non-empty string');
    if (payload.volume !== undefined) {
      assert(typeof payload.volume === 'number' && payload.volume >= 0.0 && payload.volume <= 1.0, 'Audio volume must be between 0.0 and 1.0');
    }
    return true;
  }

  /**
   * Validates GET /health API response
   */
  static validateHealthResponse(body, statusCode = 200) {
    assert.strictEqual(statusCode, 200, 'Health check status code must be 200');
    assert(body && typeof body === 'object', 'Health body must be an object');
    assert.strictEqual(body.status, 'ok', 'Health status must be "ok"');
    assert(typeof body.version === 'string', 'Health response must contain version');
    return true;
  }

  /**
   * Validates GET /api/games response
   */
  static validateGamesListResponse(body, statusCode = 200) {
    assert.strictEqual(statusCode, 200, 'Games list status code must be 200');
    const games = Array.isArray(body) ? body : body?.games;
    assert(Array.isArray(games), 'Games response must contain an array of games');
    assert(games.length > 0, 'Games list must contain at least one game');
    for (const game of games) {
      assert(typeof game.id === 'string' && game.id.length > 0, 'Game must have a string id');
      assert(typeof game.title === 'string' && game.title.length > 0, 'Game must have a string title');
      const url = game.url || game.entry_point;
      assert(typeof url === 'string' && url.length > 0, 'Game must have an entry url / entry_point');
    }
    return true;
  }

  /**
   * Validates POST /api/scores response
   */
  static validateScoreSubmissionResponse(body, statusCode = 201) {
    assert([200, 201].includes(statusCode), 'Score submission status code must be 200 or 201');
    assert(body && typeof body === 'object', 'Score response must be an object');
    assert(body.status === 'success' || body.success === true, 'Score submission must indicate success');
    if (body.rank !== undefined) {
      assert(typeof body.rank === 'number' && body.rank >= 1, 'Rank must be a positive integer');
    }
    return true;
  }

  /**
   * Validates GET /api/leaderboard response
   */
  static validateLeaderboardResponse(body, statusCode = 200) {
    assert.strictEqual(statusCode, 200, 'Leaderboard status code must be 200');
    const entries = Array.isArray(body) ? body : body?.leaderboard;
    assert(Array.isArray(entries), 'Leaderboard must be an array of entries');
    let previousScore = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      assert(typeof entry.score === 'number', `Leaderboard entry ${i} must have a numeric score`);
      assert(entry.score <= previousScore, `Leaderboard must be sorted descending: ${entry.score} > ${previousScore}`);
      previousScore = entry.score;
      if (entry.rank !== undefined) {
        assert.strictEqual(entry.rank, i + 1, `Rank should match index + 1: ${entry.rank} vs ${i + 1}`);
      }
    }
    return true;
  }

  /**
   * Validates AWS Lambda APIGatewayV2HTTPResponse format
   */
  static validateLambdaResponseV2(response) {
    assert(response && typeof response === 'object', 'Lambda response must be an object');
    assert(typeof response.statusCode === 'number', 'Lambda response must have numeric statusCode');
    assert(response.headers && typeof response.headers === 'object', 'Lambda response must have headers object');
    assert(typeof response.body === 'string', 'Lambda response body must be a string');
    if (response.isBase64Encoded !== undefined) {
      assert(typeof response.isBase64Encoded === 'boolean', 'isBase64Encoded must be a boolean');
    }
    return true;
  }

  /**
   * Validates xcodegen project.yml specification structure
   */
  static validateProjectYmlStructure(projectObj) {
    assert(projectObj && typeof projectObj === 'object', 'project.yml parsed object must be an object');
    assert(typeof projectObj.name === 'string', 'project.yml must have name');
    assert(projectObj.targets && typeof projectObj.targets === 'object', 'project.yml must have targets');
    assert(projectObj.targets.GameGram, 'project.yml must define GameGram target');
    assert(projectObj.targets.GameGramTests, 'project.yml must define GameGramTests target');
    return true;
  }
}

module.exports = { ProtocolValidator };
