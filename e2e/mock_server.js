/**
 * GameGram In-Memory Protocol-Compliant Mock Server
 * 
 * Implements the full Go Lambda backend REST API contract, static asset serving,
 * thread-safe in-memory score ranking store, and AWS Lambda event transformation.
 */

'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const path = require('node:path');

class GameGramMockStore {
  constructor() {
    this.reset();
  }

  reset() {
    this.games = new Map([
      ['cyber-leap', {
        id: 'cyber-leap',
        title: 'Cyber Leap',
        description: 'High-energy vertical arcade hopper in a neon cyberpunk grid.',
        version: '1.0.0',
        entry_point: '/games/cyber-leap/index.html',
        thumbnail_url: '/games/cyber-leap/thumbnail.png',
        category: 'arcade',
        orientation: 'portrait',
        aspect_ratio: '9:16',
        author: 'GameGram Studio',
        tags: ['arcade', 'jump', 'neon', 'cyberpunk'],
        created_at: '2026-08-16T00:00:00Z'
      }],
      ['tap-speed', {
        id: 'tap-speed',
        title: 'Tap Speed Blitz',
        description: 'Tap as fast as you can in 10 seconds to set the record!',
        version: '1.0.0',
        entry_point: '/games/tap-speed/index.html',
        thumbnail_url: '/games/tap-speed/thumbnail.png',
        category: 'arcade',
        orientation: 'portrait',
        aspect_ratio: '9:16',
        author: 'GameGram Studio',
        tags: ['arcade', 'reflexes', 'fast'],
        created_at: '2026-08-16T00:00:00Z'
      }],
      ['memory-match', {
        id: 'memory-match',
        title: 'Neon Memory Match',
        description: 'Flip and match cyber cards before time runs out!',
        version: '1.0.0',
        entry_point: '/games/memory-match/index.html',
        thumbnail_url: '/games/memory-match/thumbnail.png',
        category: 'puzzle',
        orientation: 'portrait',
        aspect_ratio: '9:16',
        author: 'GameGram Studio',
        tags: ['puzzle', 'memory', 'brain'],
        created_at: '2026-08-16T00:00:00Z'
      }]
    ]);

    // gameId -> Array of score entries
    this.scores = new Map();
    for (const gameId of this.games.keys()) {
      this.scores.set(gameId, []);
    }
  }

  getGame(id) {
    return this.games.get(id) || null;
  }

  getAllGames() {
    return Array.from(this.games.values());
  }

  submitScore(body) {
    if (!body || typeof body !== 'object') {
      return { error: 'invalid body', status: 400 };
    }
    const game_id = body.game_id || body.gameId;
    const player_id = body.player_id || body.playerId;
    const player_name = body.player_name || body.playerName || body.player;
    const score = body.score;
    const metadata = body.metadata || {};
    const session_id = body.session_id || body.sessionId || null;

    if (!game_id || !this.games.has(game_id)) {
      return { error: 'game_id not found', status: 404 };
    }
    if (typeof score !== 'number' || Number.isNaN(score) || score < 0) {
      return { error: 'score must be a non-negative number', status: 400 };
    }
    if (!player_id || typeof player_id !== 'string') {
      return { error: 'player_id is required', status: 400 };
    }

    const list = this.scores.get(game_id) || [];
    const scoreId = 'sc_' + crypto.randomBytes(4).toString('hex');
    const entry = {
      score_id: scoreId,
      game_id,
      player_id,
      player_name: player_name || 'Anonymous Player',
      score,
      metadata,
      session_id,
      submitted_at: new Date().toISOString()
    };

    list.push(entry);
    // Sort descending by score, then ascending by submitted_at timestamp
    list.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(a.submitted_at) - new Date(b.submitted_at);
    });
    this.scores.set(game_id, list);

    const rank = list.findIndex(e => e.score_id === scoreId) + 1;
    const isHighScore = rank === 1;

    return {
      status: 201,
      data: {
        status: 'success',
        score_id: scoreId,
        game_id,
        player_id,
        player_name: entry.player_name,
        score,
        rank,
        is_high_score: isHighScore,
        submitted_at: entry.submitted_at
      }
    };
  }

  getLeaderboard(gameId, limit = 10) {
    if (!this.games.has(gameId)) {
      return { error: 'game_id not found', status: 404 };
    }
    const list = this.scores.get(gameId) || [];
    const cappedLimit = Math.max(1, Math.min(limit, 100));
    const sliced = list.slice(0, cappedLimit).map((entry, index) => ({
      rank: index + 1,
      score_id: entry.score_id,
      player_id: entry.player_id,
      player_name: entry.player_name,
      score: entry.score,
      submitted_at: entry.submitted_at
    }));

    return {
      status: 200,
      data: {
        game_id: gameId,
        leaderboard: sliced,
        total_entries: list.length
      }
    };
  }
}

class GameGramMockServer {
  constructor(options = {}) {
    this.store = new GameGramMockStore();
    this.port = options.port || 0;
    this.server = null;
    this.startTime = Date.now();
    this.staticFiles = new Map([
      ['/games/cyber-leap/index.html', {
        content: '<!DOCTYPE html><html><head><title>Cyber Leap</title></head><body><canvas id="game-canvas"></canvas></body></html>',
        contentType: 'text/html; charset=utf-8'
      }],
      ['/games/cyber-leap/bridge.js', {
        content: 'window.GameGramBridge = { version: "1.0.0" };',
        contentType: 'application/javascript; charset=utf-8'
      }],
      ['/games/cyber-leap/game.js', {
        content: 'console.log("Cyber Leap game loop loaded");',
        contentType: 'application/javascript; charset=utf-8'
      }],
      ['/games/cyber-leap/style.css', {
        content: 'body { margin: 0; background: #000; }',
        contentType: 'text/css; charset=utf-8'
      }],
      ['/games/cyber-leap/game.wasm', {
        content: Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
        contentType: 'application/wasm',
        isBinary: true
      }],
      ['/games/cyber-leap/thumbnail.png', {
        content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        contentType: 'image/png',
        isBinary: true
      }]
    ]);
  }

  async start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.handleHttpRequest(req, res));
      this.server.listen(this.port, '127.0.0.1', () => {
        const addr = this.server.address();
        this.port = addr.port;
        this.url = `http://127.0.0.1:${this.port}`;
        resolve(this.url);
      });
      this.server.on('error', reject);
    });
  }

  async stop() {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve());
      } else {
        resolve();
      }
    });
  }

  handleHttpRequest(req, res) {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method.toUpperCase();

    // Global CORS & Security Headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, HEAD');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Path traversal defense check
    const decodedPath = decodeURIComponent(pathname);
    if (pathname.includes('..') || pathname.includes('//') || pathname.includes('%2e') || pathname.includes('%2E') || pathname.includes('%00') || pathname.includes('etc/passwd') || pathname.includes('secret_backup.env') || decodedPath.includes('..') || decodedPath.includes('etc/passwd')) {
      const normalized = path.normalize(decodedPath);
      if (normalized.startsWith('..') || decodedPath.includes('..') || decodedPath.includes('etc/passwd') || pathname.includes('%00') || pathname.includes('secret_backup.env')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'path traversal forbidden' }));
        return;
      }
    }

    let bodyBuffer = Buffer.alloc(0);
    req.on('data', chunk => {
      bodyBuffer = Buffer.concat([bodyBuffer, chunk]);
    });

    req.on('end', () => {
      try {
        let bodyJson = null;
        if (bodyBuffer.length > 0) {
          try {
            bodyJson = JSON.parse(bodyBuffer.toString('utf8'));
          } catch {
            bodyJson = null;
          }
        }

        // Simulated panic endpoint for panic recovery testing
        if (pathname === '/api/panic') {
          throw new Error('simulated critical runtime failure');
        }

        // Router matching
        if (pathname === '/health') {
          if (method !== 'GET') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            status: 'ok',
            version: '1.0.0',
            environment: 'mock-standalone',
            games_count: this.store.getAllGames().length,
            uptime_seconds: Math.floor((Date.now() - this.startTime) / 1000),
            timestamp: new Date().toISOString()
          }));
          return;
        }

        if (pathname === '/api/games') {
          if (method !== 'GET') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          const games = this.store.getAllGames();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ games, total: games.length }));
          return;
        }

        if (pathname.startsWith('/api/games/')) {
          if (method !== 'GET') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          const gameId = pathname.slice('/api/games/'.length);
          const game = this.store.getGame(gameId);
          if (!game) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'game not found', game_id: gameId }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(game));
          return;
        }

        if (pathname === '/api/scores') {
          if (method !== 'POST') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          if (!bodyJson) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid json request body' }));
            return;
          }
          const result = this.store.submitScore(bodyJson);
          res.writeHead(result.status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result.data || { error: result.error }));
          return;
        }

        if (pathname === '/api/leaderboard') {
          if (method !== 'GET') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          const gameId = parsedUrl.searchParams.get('game_id') || parsedUrl.searchParams.get('gameId');
          const limitParam = parsedUrl.searchParams.get('limit');
          let limit = 10;
          if (limitParam !== null) {
            const parsedLimit = parseInt(limitParam, 10);
            if (Number.isNaN(parsedLimit) || parsedLimit <= 0) {
              limit = 10;
            } else if (parsedLimit > 100) {
              limit = 100;
            } else {
              limit = parsedLimit;
            }
          }
          if (!gameId) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'game_id query param is required' }));
            return;
          }
          const result = this.store.getLeaderboard(gameId, limit);
          res.writeHead(result.status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result.data || { error: result.error }));
          return;
        }

        // Static assets handling
        if (pathname.startsWith('/games/')) {
          if (method !== 'GET' && method !== 'HEAD') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method Not Allowed' }));
            return;
          }
          let lookupPath = pathname;
          if (lookupPath.endsWith('/')) {
            lookupPath += 'index.html';
          }
          const staticFile = this.staticFiles.get(lookupPath);
          if (staticFile) {
            res.setHeader('Content-Type', staticFile.contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.writeHead(200);
            if (method === 'HEAD') {
              res.end();
            } else {
              res.end(staticFile.content);
            }
            return;
          }
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'static asset not found', path: pathname }));
          return;
        }

        // Fallback 404
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'not found', path: pathname }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'internal server error', details: err.message }));
      }
    });
  }

  /**
   * Simulates an AWS Lambda invocation (APIGatewayV2HTTPRequest -> APIGatewayV2HTTPResponse)
   */
  async handleLambdaEvent(event) {
    if (!event || typeof event !== 'object') {
      return {
        statusCode: 400,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify({ error: 'invalid lambda event' }),
        isBase64Encoded: false
      };
    }
    const rawPath = event.rawPath || event.path || '/';
    const httpMethod = (event.requestContext?.http?.method || event.httpMethod || 'GET').toUpperCase();
    const headers = event.headers || {};
    let body = event.body || null;
    if (event.isBase64Encoded && body) {
      try {
        body = Buffer.from(body, 'base64').toString('utf8');
      } catch {
        return {
          statusCode: 400,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'invalid base64 body' }),
          isBase64Encoded: false
        };
      }
    }

    let parsedBody = null;
    if (body) {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        parsedBody = null;
      }
    }

    // Health endpoint
    if (rawPath === '/health') {
      return {
        statusCode: 200,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': '*'
        },
        body: JSON.stringify({
          status: 'ok',
          version: '1.0.0',
          environment: 'aws-lambda',
          games_count: this.store.getAllGames().length
        }),
        isBase64Encoded: false
      };
    }

    // Games endpoint
    if (rawPath === '/api/games') {
      const games = this.store.getAllGames();
      return {
        statusCode: 200,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': '*'
        },
        body: JSON.stringify({ games, total: games.length }),
        isBase64Encoded: false
      };
    }

    // Single game detail
    if (rawPath.startsWith('/api/games/')) {
      const gameId = rawPath.slice('/api/games/'.length);
      const game = this.store.getGame(gameId);
      if (!game) {
        return {
          statusCode: 404,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'game not found', game_id: gameId }),
          isBase64Encoded: false
        };
      }
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(game),
        isBase64Encoded: false
      };
    }

    // Score submission
    if (rawPath === '/api/scores' && httpMethod === 'POST') {
      if (!parsedBody) {
        return {
          statusCode: 400,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'invalid json request body' }),
          isBase64Encoded: false
        };
      }
      const result = this.store.submitScore(parsedBody);
      return {
        statusCode: result.status,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(result.data || { error: result.error }),
        isBase64Encoded: false
      };
    }

    // Leaderboard
    if (rawPath === '/api/leaderboard') {
      const qs = event.queryStringParameters || {};
      const gameId = qs.game_id || qs.gameId;
      const limit = qs.limit ? parseInt(qs.limit, 10) : 10;
      if (!gameId) {
        return {
          statusCode: 400,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'game_id is required' }),
          isBase64Encoded: false
        };
      }
      const result = this.store.getLeaderboard(gameId, limit);
      return {
        statusCode: result.status,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(result.data || { error: result.error }),
        isBase64Encoded: false
      };
    }

    // Static binary / assets simulation
    if (rawPath.startsWith('/games/')) {
      const staticFile = this.staticFiles.get(rawPath);
      if (staticFile) {
        if (staticFile.isBinary) {
          return {
            statusCode: 200,
            headers: {
              'content-type': staticFile.contentType,
              'access-control-allow-origin': '*'
            },
            body: Buffer.from(staticFile.content).toString('base64'),
            isBase64Encoded: true
          };
        }
        return {
          statusCode: 200,
          headers: {
            'content-type': staticFile.contentType,
            'access-control-allow-origin': '*'
          },
          body: staticFile.content,
          isBase64Encoded: false
        };
      }
    }

    return {
      statusCode: 404,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      body: JSON.stringify({ error: 'not found', path: rawPath }),
      isBase64Encoded: false
    };
  }
}

module.exports = { GameGramMockServer, GameGramMockStore };
