
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let isPlaying = false, loopId = null, score = 0, frames = 0;
const box = { x: 50, y: 150, w: 30, h: 30, gravity: 0.25, velocity: 0, jump: -6 };
let pipes = [];

window.bridge = new GameGramBridgeSDK('flappy-box', '1.0.0');
bridge.on('start', () => { isPlaying = true; reset(); loop(); });
bridge.on('pause', () => { isPlaying = false; cancelAnimationFrame(loopId); });
bridge.on('resume', () => { isPlaying = true; loop(); });
bridge.on('restart', () => { isPlaying = true; reset(); loop(); });
bridge.ready();

function jump() { if(isPlaying) box.velocity = box.jump; bridge.haptic('light'); }
window.addEventListener('touchstart', jump);
window.addEventListener('mousedown', jump);

function reset() {
    box.y = 150; box.velocity = 0; pipes = []; score = 0; frames = 0; scoreEl.innerText = score;
}

function update() {
    if(!isPlaying) return;
    box.velocity += box.gravity;
    box.y += box.velocity;

    if (frames % 100 === 0) {
        let gapY = Math.random() * (canvas.height - 300) + 100;
        pipes.push({ x: canvas.width, y: gapY, w: 50, passed: false });
    }

    for (let i = 0; i < pipes.length; i++) {
        let p = pipes[i];
        p.x -= 3;
        
        // Collision
        if (box.x + box.w > p.x && box.x < p.x + p.w && (box.y < p.y || box.y + box.h > p.y + 150)) {
            isPlaying = false;
            bridge.gameOver(score);
            bridge.haptic('heavy');
        }
        if (box.y + box.h >= canvas.height || box.y <= 0) {
            isPlaying = false;
            bridge.gameOver(score);
            bridge.haptic('heavy');
        }
        
        // Score
        if (p.x + p.w < box.x && !p.passed) {
            score++; p.passed = true;
            scoreEl.innerText = score;
            bridge.scoreUpdate(score);
        }
    }
    pipes = pipes.filter(p => p.x + p.w > 0);
    frames++;
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ff0';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    
    ctx.fillStyle = '#2ecc71';
    for (let p of pipes) {
        ctx.fillRect(p.x, 0, p.w, p.y);
        ctx.fillRect(p.x, p.y + 150, p.w, canvas.height);
    }
}

function loop() {
    if(!isPlaying) return;
    update(); draw();
    loopId = requestAnimationFrame(loop);
}
        