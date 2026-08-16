
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreDisplay = document.getElementById('score-display');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let score = 0;
let isPlaying = false;
let loopId = null;

const paddle = { width: 100, height: 20, x: canvas.width/2 - 50, y: canvas.height - 50 };
const ball = { x: canvas.width/2, y: 50, radius: 10, dx: 5, dy: 5 };

// Bridge Init
window.bridge = new GameGramBridgeSDK('neon-pong', '1.0.0');
bridge.on('start', () => { isPlaying = true; resetGame(); loop(); });
bridge.on('pause', () => { isPlaying = false; cancelAnimationFrame(loopId); });
bridge.on('resume', () => { isPlaying = true; loop(); });
bridge.on('restart', () => { isPlaying = true; resetGame(); loop(); });
bridge.ready();

canvas.addEventListener('touchmove', (e) => {
    paddle.x = e.touches[0].clientX - paddle.width / 2;
});
canvas.addEventListener('mousemove', (e) => {
    paddle.x = e.clientX - paddle.width / 2;
});

function resetGame() {
    score = 0;
    ball.x = canvas.width/2;
    ball.y = 50;
    ball.dx = 5;
    ball.dy = 5;
    scoreDisplay.innerText = "Score: 0";
}

function update() {
    if (!isPlaying) return;
    ball.x += ball.dx;
    ball.y += ball.dy;

    if (ball.x + ball.radius > canvas.width || ball.x - ball.radius < 0) ball.dx *= -1;
    if (ball.y - ball.radius < 0) ball.dy *= -1;

    // Paddle collision
    if (ball.y + ball.radius > paddle.y && ball.x > paddle.x && ball.x < paddle.x + paddle.width) {
        ball.dy = -Math.abs(ball.dy);
        score++;
        bridge.scoreUpdate(score);
        scoreDisplay.innerText = "Score: " + score;
        ball.dx *= 1.05;
        ball.dy *= 1.05;
        bridge.haptic('light');
    }

    // Game Over
    if (ball.y + ball.radius > canvas.height) {
        isPlaying = false;
        bridge.gameOver(score);
        bridge.haptic('heavy');
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0ff';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#0ff';
    
    // Paddle
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    
    // Ball
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI*2);
    ctx.fill();
    ctx.closePath();
}

function loop() {
    if (!isPlaying) return;
    update();
    draw();
    loopId = requestAnimationFrame(loop);
}
        