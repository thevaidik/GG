
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const colors = ['#e74c3c', '#3498db'];
let isPlaying = false, loopId = null, score = 0;
let playerColorIndex = 0;
let fallingBlocks = [];
let frames = 0;

window.bridge = new GameGramBridgeSDK('color-match', '1.0.0');
bridge.on('start', () => { isPlaying = true; reset(); loop(); });
bridge.on('pause', () => { isPlaying = false; cancelAnimationFrame(loopId); });
bridge.on('resume', () => { isPlaying = true; loop(); });
bridge.on('restart', () => { isPlaying = true; reset(); loop(); });
bridge.ready();

window.addEventListener('touchstart', () => { playerColorIndex = 1 - playerColorIndex; bridge.haptic('light'); });
window.addEventListener('mousedown', () => { playerColorIndex = 1 - playerColorIndex; });

function reset() {
    fallingBlocks = []; score = 0; frames = 0; scoreEl.innerText = score; playerColorIndex = 0;
}

function update() {
    if(!isPlaying) return;
    if(frames % 60 === 0) {
        fallingBlocks.push({ y: 0, c: Math.floor(Math.random() * 2), speed: 5 + (score * 0.5) });
    }
    
    for (let i=0; i<fallingBlocks.length; i++) {
        let b = fallingBlocks[i];
        b.y += b.speed;
        
        let playerY = canvas.height - 150;
        if (b.y + 50 >= playerY && b.y <= playerY + 50) {
            if (b.c === playerColorIndex) {
                score++; scoreEl.innerText = score; bridge.scoreUpdate(score);
                fallingBlocks.splice(i, 1); i--;
                bridge.haptic('success');
            } else {
                isPlaying = false; bridge.gameOver(score); bridge.haptic('heavy');
            }
        } else if (b.y > canvas.height) {
            fallingBlocks.splice(i, 1); i--;
        }
    }
    frames++;
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Player
    ctx.fillStyle = colors[playerColorIndex];
    ctx.fillRect(canvas.width/2 - 50, canvas.height - 150, 100, 50);
    
    // Blocks
    for (let b of fallingBlocks) {
        ctx.fillStyle = colors[b.c];
        ctx.fillRect(canvas.width/2 - 50, b.y, 100, 50);
    }
}

function loop() {
    if(!isPlaying) return;
    update(); draw();
    loopId = requestAnimationFrame(loop);
}
        