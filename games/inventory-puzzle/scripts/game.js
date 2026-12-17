const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const inventoryList = document.querySelector("#inventory-list");
const inventoryHint = document.querySelector("#inventory-hint");
const objectiveText = document.querySelector("#objective-text");
const scoreValue = document.querySelector("#score-value");
const timerValue = document.querySelector("#timer-value");
const prompt = document.querySelector("#interaction-prompt");
const toast = document.querySelector("#toast");
const resultScreen = document.querySelector("#result-screen");
const resultKicker = document.querySelector("#result-kicker");
const resultTitle = document.querySelector("#result-title");
const resultCopy = document.querySelector("#result-copy");
const resultButton = document.querySelector("#result-button");
const roomName = document.querySelector("#room-name");
const stageStatus = document.querySelector(".stage-status");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const PLAYER_RADIUS = 13;
const keys = new Set();
const touchDirections = new Set();

const levels = [
	{
		name: "THE PUMP ROOM",
		title: "The Pump Room",
		duration: 0,
		spawn: { x: 118, y: 450 },
		item: { id: "twine", name: "A bit of twine", glyph: "~", x: 234, y: 421, description: "Rough, strong, and longer than it looks." },
		target: { id: "valve", name: "Cracked pump wheel", glyph: "O", x: 455, y: 294, before: "A broken wheel. It needs something to hold it together.", after: "The pump is turning. Something clinks out of the pipe." },
		reward: { id: "key", name: "Tiny brass key", glyph: "k", x: 687, y: 203, description: "A key for a very small lock." },
		objectName: "twine",
		targetName: "valve",
		exit: { x: 856, y: 294 },
		blockers: []
	},
	{
		name: "LIVE WIRE",
		title: "Live Wire",
		duration: 78,
		spawn: { x: 112, y: 456 },
		item: { id: "rubber", name: "Rubber overshoe", glyph: "U", x: 225, y: 203, description: "One boot, no partner. Excellent insulation." },
		target: { id: "cable", name: "Sparking cable", glyph: "!", x: 476, y: 312, before: "The cable is live. Getting near it looks like a bad idea.", after: "The rubber boot grounds the cable. The service key is revealed." },
		reward: { id: "key", name: "Service key", glyph: "k", x: 731, y: 423, description: "A little scorched, but it should work." },
		objectName: "rubber",
		targetName: "cable",
		exit: { x: 856, y: 294 },
		blockers: [
			{ x: 362, y: 192, w: 105, h: 22, min: 281, max: 680, speed: 116, direction: 1, color: "#d48349" },
			{ x: 621, y: 365, w: 102, h: 22, min: 295, max: 740, speed: 149, direction: -1, color: "#d48349" },
			{ x: 513, y: 463, w: 80, h: 18, min: 320, max: 705, speed: 99, direction: 1, color: "#dcbd58" }
		]
	}
];

let levelIndex = 0;
let game = null;
let lastFrame = 0;
let toastTimeout = 0;
let score = 0;
let selectedItem = null;

function makeGame(index) {
	const level = levels[index];
	return {
		player: { ...level.spawn },
		itemTaken: false,
		targetUsed: false,
		keyTaken: false,
		doorOpen: false,
		elapsed: 0,
		blockers: level.blockers.map(blocker => ({ ...blocker }))
	};
}

function setLevel(index, resetScore = false) {
	levelIndex = index;
	game = makeGame(index);
	selectedItem = null;
	if (resetScore) score = 0;
	resultScreen.hidden = true;
	keys.clear();
	touchDirections.clear();
	const level = levels[levelIndex];
	roomName.textContent = level.name;
	objectiveText.textContent = levelIndex === 0
		? "Find something useful. Get the old pump moving."
		: "Ground the live cable. Find the service key before time runs out.";
	document.querySelectorAll(".level-tab").forEach((button, buttonIndex) => {
		button.classList.toggle("is-active", buttonIndex === levelIndex);
		button.setAttribute("aria-pressed", String(buttonIndex === levelIndex));
	});
	stageStatus.innerHTML = "<i></i> EXPLORING";
	updateHud();
	renderInventory();
	showPrompt("Wander around. Something will catch your eye.");
}

function updateHud() {
	scoreValue.textContent = String(score).padStart(4, "0");
	if (levels[levelIndex].duration === 0) {
		timerValue.textContent = "--:--";
	} else {
		const remaining = Math.max(0, levels[levelIndex].duration - game.elapsed);
		const minutes = Math.floor(remaining / 60);
		const seconds = Math.floor(remaining % 60);
		timerValue.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
	}
}

function inventoryItems() {
	const level = levels[levelIndex];
	const items = [];
	if (game.itemTaken && !game.targetUsed) items.push(level.item);
	if (game.keyTaken && !game.doorOpen) items.push(level.reward);
	return items;
}

function renderInventory() {
	const items = inventoryItems();
	document.querySelector("#item-count").textContent = String(items.length).padStart(2, "0");
	if (!items.length) {
		inventoryList.innerHTML = '<p class="empty-inventory">Nothing in here yet.</p>';
		inventoryHint.textContent = "Pick things up. Try them on the room.";
		selectedItem = null;
		return;
	}
	inventoryList.innerHTML = "";
	items.forEach(item => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = `inventory-item${selectedItem === item.id ? " is-selected" : ""}`;
		button.setAttribute("aria-pressed", String(selectedItem === item.id));
		button.innerHTML = `<span class="item-glyph" aria-hidden="true">${item.glyph}</span><span>${item.name}</span>`;
		button.addEventListener("click", () => {
			selectedItem = selectedItem === item.id ? null : item.id;
			renderInventory();
			inventoryHint.textContent = selectedItem ? `${item.description} Now try it nearby.` : "Pick things up. Try them on the room.";
			showPrompt(selectedItem ? `Selected: ${item.name}. Find something nearby to use it on.` : "Item unselected.");
		});
		inventoryList.append(button);
	});
	inventoryHint.textContent = selectedItem ? "Move close to something and press E." : "Select an item, then use it nearby.";
}

function showPrompt(message) {
	prompt.textContent = message;
}

function showToast(message) {
	toast.textContent = message;
	toast.classList.add("is-visible");
	window.clearTimeout(toastTimeout);
	toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 1900);
}

function distance(a, b) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

function interact() {
	if (resultScreen.hidden === false) return;
	const level = levels[levelIndex];
	const player = game.player;
	const nearby = distance(player, level.item) < 48 && !game.itemTaken;
	if (nearby) {
		game.itemTaken = true;
		score += 100;
		renderInventory();
		updateHud();
		showToast(`Picked up ${level.item.name.toLowerCase()}.`);
		showPrompt("Odd little thing. Maybe the broken equipment needs it.");
		return;
	}

	const nearTarget = distance(player, level.target) < 58;
	if (nearTarget && !game.targetUsed) {
		if (!selectedItem) {
			showToast(level.target.before);
			showPrompt("Select something from your pockets, then press E here.");
			return;
		}
		if (selectedItem !== level.objectName) {
			showToast("That doesn't seem right for this.");
			return;
		}
		game.targetUsed = true;
		selectedItem = null;
		score += 250;
		renderInventory();
		updateHud();
		showToast(level.target.after);
		showPrompt("Something useful has appeared. Go take a look.");
		return;
	}

	const rewardAvailable = game.targetUsed && !game.keyTaken;
	if (rewardAvailable && distance(player, level.reward) < 48) {
		game.keyTaken = true;
		score += 150;
		renderInventory();
		updateHud();
		showToast(`Picked up ${level.reward.name.toLowerCase()}.`);
		showPrompt("The exit is locked. That little key must fit somewhere.");
		return;
	}

	if (distance(player, level.exit) < 64) {
		if (!game.keyTaken) {
			showToast("The service door is locked. Keep looking around.");
			showPrompt("There must be a key somewhere in this room.");
			return;
		}
		if (selectedItem !== "key") {
			showToast("Select the key in your pockets, then press E.");
			return;
		}
		game.doorOpen = true;
		score += 300;
		updateHud();
		finishLevel();
		return;
	}

	if (selectedItem) showPrompt("Nothing nearby looks like a match. Keep exploring.");
	else showPrompt("Nothing to pick up here. Try moving closer to something interesting.");
}

function finishLevel() {
	stageStatus.innerHTML = "<i></i> SOLVED";
	if (levelIndex === 0) {
		resultKicker.textContent = "ROOM 01 COMPLETE";
		resultTitle.textContent = "The pump is back.";
		resultCopy.textContent = "A quiet click. A door you hadn't noticed before swings open.";
		resultButton.innerHTML = 'ENTER ROOM 02 <span aria-hidden="true">→</span>';
		objectiveText.textContent = "Solved. Ready for a little more pressure?";
	} else {
		resultKicker.textContent = "FIELD NOTES COMPLETE";
		resultTitle.textContent = "Thinking sideways.";
		resultCopy.textContent = `Both rooms cleared. You finished with ${String(score).padStart(4, "0")} points.`;
		resultButton.innerHTML = 'PLAY AGAIN <span aria-hidden="true">↻</span>';
		objectiveText.textContent = "Every oddment has its place. Eventually.";
	}
	resultScreen.hidden = false;
}

function loseLevel() {
	stageStatus.innerHTML = "<i></i> TIME UP";
	resultKicker.textContent = "THE CURRENT CAUGHT UP";
	resultTitle.textContent = "Not quite this time.";
	resultCopy.textContent = "The cable is still live. Take another look around the room.";
	resultButton.innerHTML = 'TRY AGAIN <span aria-hidden="true">↻</span>';
	resultScreen.hidden = false;
}

function rectsOverlap(a, b) {
	return a.x - a.r < b.x + b.w / 2 && a.x + a.r > b.x - b.w / 2 &&
		a.y - a.r < b.y + b.h / 2 && a.y + a.r > b.y - b.h / 2;
}

function update(delta) {
	if (!game || !resultScreen.hidden) return;
	const level = levels[levelIndex];
	const player = game.player;
	const horizontal = Number(keys.has("ArrowRight") || keys.has("d") || touchDirections.has("right")) - Number(keys.has("ArrowLeft") || keys.has("a") || touchDirections.has("left"));
	const vertical = Number(keys.has("ArrowDown") || keys.has("s") || touchDirections.has("down")) - Number(keys.has("ArrowUp") || keys.has("w") || touchDirections.has("up"));
	const magnitude = Math.hypot(horizontal, vertical) || 1;
	const speed = 190;
	const next = { x: player.x + (horizontal / magnitude) * speed * delta, y: player.y + (vertical / magnitude) * speed * delta, r: PLAYER_RADIUS };
	next.x = Math.max(81, Math.min(879, next.x));
	next.y = Math.max(98, Math.min(500, next.y));

	for (const blocker of game.blockers) {
		blocker.x += blocker.speed * blocker.direction * delta;
		if (blocker.x > blocker.max || blocker.x < blocker.min) {
			blocker.direction *= -1;
			blocker.x = Math.max(blocker.min, Math.min(blocker.max, blocker.x));
		}
		const collision = { x: blocker.x, y: blocker.y, w: blocker.w, h: blocker.h };
		if (rectsOverlap(next, collision)) {
			next.x = player.x;
			next.y = player.y;
		}
	}
	player.x = next.x;
	player.y = next.y;

	if (level.duration > 0) {
		game.elapsed += delta;
		if (game.elapsed >= level.duration) {
			game.elapsed = level.duration;
			updateHud();
			loseLevel();
		}
	}
	updateHud();
}

function drawBackground() {
	context.fillStyle = "#b9c59e";
	context.fillRect(0, 0, WIDTH, HEIGHT);
	context.fillStyle = "#aeba93";
	context.fillRect(30, 30, 900, 500);
	for (let y = 44; y < 520; y += 32) {
		for (let x = 44 + (Math.floor(y / 32) % 2) * 16; x < 925; x += 32) {
			context.fillStyle = ((x + y) % 3 === 0) ? "rgba(48, 73, 52, .035)" : "rgba(244, 241, 201, .055)";
			context.fillRect(x, y, 1, 1);
		}
	}
	context.fillStyle = "#354c3c";
	context.fillRect(30, 30, 900, 18);
	context.fillRect(30, 512, 900, 18);
	context.fillRect(30, 30, 18, 500);
	context.fillRect(912, 30, 18, 500);
	context.fillStyle = "#607154";
	context.fillRect(48, 48, 864, 5);
	context.fillRect(48, 507, 864, 5);
	context.fillRect(48, 48, 5, 459);
	context.fillRect(907, 48, 5, 459);
	context.fillStyle = "rgba(44, 66, 49, .15)";
	context.fillRect(48, 72, 864, 1);
	context.fillRect(48, 489, 864, 1);
}

function drawDecor(level) {
	context.save();
	if (levelIndex === 0) {
		context.fillStyle = "#687957";
		context.fillRect(96, 116, 138, 82);
		context.fillStyle = "#d3d0a6";
		context.fillRect(102, 122, 126, 70);
		context.fillStyle = "#607352";
		context.fillRect(108, 128, 114, 7);
		context.fillRect(108, 179, 114, 7);
		context.fillStyle = "#a28455";
		context.fillRect(130, 143, 59, 24);
		context.fillStyle = "#d4c288";
		context.fillRect(139, 149, 40, 4);
		context.fillRect(139, 158, 30, 3);
		drawPipe(305, 130, 144, "#75805d");
		drawPipe(598, 105, 117, "#75805d");
		drawCrates(735, 127, 2);
		drawPlant(786, 434);
		drawPlant(133, 315);
		drawGrate(320, 322, "#627353");
		drawWindow(821, 105, 52, 72);
	} else {
		context.fillStyle = "#687957";
		context.fillRect(92, 113, 144, 82);
		context.fillStyle = "#d0d0a8";
		context.fillRect(98, 119, 132, 70);
		context.fillStyle = "#768063";
		context.fillRect(104, 126, 120, 6);
		drawPipe(290, 126, 160, "#75805d");
		drawPipe(635, 122, 123, "#75805d");
		drawCrates(750, 122, 2);
		drawPlant(177, 367);
		drawPlant(813, 189);
		drawGrate(350, 423, "#627353");
		drawWindow(821, 105, 52, 72);
		context.fillStyle = "rgba(205, 87, 50, .15)";
		context.fillRect(397, 264, 158, 96);
		context.strokeStyle = "rgba(175, 70, 38, .45)";
		context.setLineDash([5, 5]);
		context.lineWidth = 2;
		context.strokeRect(397, 264, 158, 96);
		context.setLineDash([]);
	}
	context.restore();
}

function drawPipe(x, y, width, color) {
	context.fillStyle = color;
	context.fillRect(x, y, width, 11);
	context.fillRect(x + width - 12, y, 12, 42);
	context.fillStyle = "rgba(236, 223, 164, .45)";
	context.fillRect(x + 5, y + 3, width - 24, 2);
	context.fillRect(x + width - 9, y + 12, 3, 25);
}

function drawCrates(x, y, count) {
	for (let index = 0; index < count; index += 1) {
		const offset = index * 35;
		context.fillStyle = "#8a714a";
		context.fillRect(x + offset, y + offset * .28, 31, 31);
		context.strokeStyle = "#655b3c";
		context.lineWidth = 2;
		context.strokeRect(x + offset + 3, y + offset * .28 + 3, 25, 25);
		context.beginPath();
		context.moveTo(x + offset + 5, y + offset * .28 + 5);
		context.lineTo(x + offset + 26, y + offset * .28 + 26);
		context.moveTo(x + offset + 26, y + offset * .28 + 5);
		context.lineTo(x + offset + 5, y + offset * .28 + 26);
		context.stroke();
	}
}

function drawPlant(x, y) {
	context.fillStyle = "#7b6642";
	context.fillRect(x - 9, y + 10, 20, 17);
	context.fillStyle = "#526c45";
	context.fillRect(x - 3, y - 10, 7, 24);
	context.fillRect(x - 15, y - 3, 16, 6);
	context.fillRect(x + 1, y - 11, 16, 6);
	context.fillRect(x + 4, y + 1, 14, 6);
}

function drawGrate(x, y, color) {
	context.fillStyle = color;
	context.fillRect(x, y, 68, 34);
	context.strokeStyle = "rgba(37, 56, 42, .62)";
	context.lineWidth = 2;
	for (let offset = 8; offset < 68; offset += 12) {
		context.beginPath();
		context.moveTo(x + offset, y + 3);
		context.lineTo(x + offset, y + 31);
		context.stroke();
	}
	context.fillStyle = "#a2ad83";
	context.fillRect(x + 3, y + 3, 62, 2);
}

function drawWindow(x, y, width, height) {
	context.fillStyle = "#61735b";
	context.fillRect(x, y, width, height);
	context.fillStyle = "#a8b99a";
	context.fillRect(x + 5, y + 5, width - 10, height - 10);
	context.fillStyle = "#788e73";
	context.fillRect(x + width / 2 - 2, y + 5, 4, height - 10);
	context.fillRect(x + 5, y + height / 2 - 2, width - 10, 4);
	context.fillStyle = "rgba(235, 231, 186, .34)";
	context.fillRect(x + 9, y + 9, 8, 18);
}

function drawInteractable(x, y, glyph, label, active = true, color = "#e5d38c") {
	if (!active) return;
	context.save();
	context.fillStyle = "rgba(43, 62, 45, .18)";
	context.beginPath();
	context.ellipse(x, y + 14, 20, 6, 0, 0, Math.PI * 2);
	context.fill();
	context.fillStyle = color;
	context.fillRect(x - 12, y - 12, 24, 24);
	context.fillStyle = "#263b30";
	context.font = "bold 17px 'DM Mono', monospace";
	context.textAlign = "center";
	context.textBaseline = "middle";
	context.fillText(glyph, x, y + 1);
	context.fillStyle = "rgba(38, 57, 43, .8)";
	context.font = "9px 'DM Mono', monospace";
	context.fillText(label.toUpperCase(), x, y + 29);
	context.restore();
}

function drawTarget(level) {
	const target = level.target;
	context.save();
	context.fillStyle = "#53684c";
	context.fillRect(target.x - 31, target.y - 28, 62, 56);
	context.fillStyle = "#7a8a62";
	context.fillRect(target.x - 25, target.y - 22, 50, 44);
	if (levelIndex === 0) {
		context.strokeStyle = game.targetUsed ? "#d6dc9c" : "#404e3b";
		context.lineWidth = 5;
		context.beginPath();
		context.arc(target.x, target.y, 17, 0, Math.PI * 2);
		context.stroke();
		context.fillStyle = "#b49a60";
		context.fillRect(target.x - 5, target.y - 5, 10, 10);
		if (game.targetUsed) {
			context.strokeStyle = "#d7ed75";
			context.lineWidth = 2;
			context.beginPath();
			context.arc(target.x, target.y, 25 + Math.sin(game.elapsed * 3) * 2, 0, Math.PI * 2);
			context.stroke();
		}
	} else {
		context.strokeStyle = game.targetUsed ? "#91a06f" : "#d65d3e";
		context.lineWidth = 5;
		context.beginPath();
		context.moveTo(target.x - 20, target.y - 13);
		context.lineTo(target.x + 17, target.y + 13);
		context.moveTo(target.x + 19, target.y - 14);
		context.lineTo(target.x - 16, target.y + 15);
		context.stroke();
		if (!game.targetUsed) {
			const spark = Math.sin(game.elapsed * 13) > 0;
			context.fillStyle = spark ? "#ffe57d" : "#fb8864";
			context.fillRect(target.x - 4, target.y - 25, 8, 8);
			context.fillRect(target.x + 22, target.y + 5, 6, 6);
		}
	}
	context.fillStyle = "#344631";
	context.font = "9px 'DM Mono', monospace";
	context.textAlign = "center";
	context.fillText(game.targetUsed ? "WORKING" : (levelIndex === 0 ? "BROKEN PUMP" : "LIVE CABLE"), target.x, target.y + 43);
	context.restore();
}

function drawDoor(level) {
	const x = level.exit.x;
	const y = level.exit.y;
	context.fillStyle = "#344b3b";
	context.fillRect(x - 25, y - 46, 50, 92);
	context.fillStyle = game.doorOpen ? "#bec898" : "#795f40";
	context.fillRect(x - 19, y - 40, 38, 80);
	context.fillStyle = game.doorOpen ? "#e5ebbc" : "#a58a55";
	context.fillRect(x + 9, y - 2, 4, 4);
	context.fillStyle = "#354a39";
	context.font = "9px 'DM Mono', monospace";
	context.textAlign = "center";
	context.fillText(game.doorOpen ? "OPEN" : "EXIT", x, y + 58);
}

function drawBlockers() {
	for (const blocker of game.blockers) {
		context.fillStyle = "rgba(39, 50, 38, .2)";
		context.fillRect(blocker.x - blocker.w / 2 + 3, blocker.y - blocker.h / 2 + 5, blocker.w, blocker.h);
		context.fillStyle = blocker.color;
		context.fillRect(blocker.x - blocker.w / 2, blocker.y - blocker.h / 2, blocker.w, blocker.h);
		context.fillStyle = "#f0d477";
		for (let stripe = -blocker.w / 2 + 5; stripe < blocker.w / 2 - 7; stripe += 18) {
			context.beginPath();
			context.moveTo(blocker.x + stripe, blocker.y - 8);
			context.lineTo(blocker.x + stripe + 8, blocker.y - 8);
			context.lineTo(blocker.x + stripe + 2, blocker.y + 8);
			context.lineTo(blocker.x + stripe - 6, blocker.y + 8);
			context.fill();
		}
	}
}

function drawPlayer() {
	const { x, y } = game.player;
	const moving = keys.size > 0 || touchDirections.size > 0;
	const bob = moving ? Math.sin(performance.now() / 70) * 1.3 : 0;
	context.fillStyle = "rgba(32, 49, 37, .25)";
	context.beginPath();
	context.ellipse(x, y + 13, 14, 6, 0, 0, Math.PI * 2);
	context.fill();
	context.fillStyle = "#b0583e";
	context.fillRect(x - 10, y - 7 + bob, 20, 18);
	context.fillStyle = "#e5d4a0";
	context.fillRect(x - 8, y - 13 + bob, 16, 10);
	context.fillStyle = "#293e31";
	context.fillRect(x - 5, y - 10 + bob, 3, 3);
	context.fillRect(x + 3, y - 10 + bob, 3, 3);
	context.fillStyle = "#758353";
	context.fillRect(x - 8, y + 9 + bob, 6, 6);
	context.fillRect(x + 2, y + 9 + bob, 6, 6);
}

function drawProximity() {
	const level = levels[levelIndex];
	const candidates = [];
	if (!game.itemTaken) candidates.push({ x: level.item.x, y: level.item.y, message: `E  PICK UP ${level.item.name.toUpperCase()}` });
	if (!game.targetUsed) candidates.push({ x: level.target.x, y: level.target.y, message: selectedItem ? `E  USE ${selectedItem.toUpperCase()} HERE` : "SELECT AN ITEM  +  E" });
	if (game.targetUsed && !game.keyTaken) candidates.push({ x: level.reward.x, y: level.reward.y, message: `E  PICK UP ${level.reward.name.toUpperCase()}` });
	candidates.push({ x: level.exit.x, y: level.exit.y, message: game.keyTaken ? "SELECT KEY  +  E" : "LOCKED" });
	const near = candidates.find(candidate => distance(game.player, candidate) < 54);
	if (!near) return;
	context.fillStyle = "rgba(26, 40, 31, .88)";
	context.fillRect(game.player.x - 62, game.player.y - 42, 124, 17);
	context.fillStyle = "#e5edb8";
	context.font = "8px 'DM Mono', monospace";
	context.textAlign = "center";
	context.textBaseline = "middle";
	context.fillText(near.message, game.player.x, game.player.y - 34);
}

function draw() {
	const level = levels[levelIndex];
	drawBackground();
	drawDecor(level);
	drawDoor(level);
	drawTarget(level);
	if (!game.itemTaken) drawInteractable(level.item.x, level.item.y, level.item.glyph, level.item.id, true, "#e7d596");
	if (game.targetUsed && !game.keyTaken) drawInteractable(level.reward.x, level.reward.y, level.reward.glyph, "key", true, "#e2c868");
	drawBlockers();
	drawPlayer();
	drawProximity();
}

function loop(timestamp) {
	const delta = Math.min((timestamp - lastFrame) / 1000 || 0, .04);
	lastFrame = timestamp;
	update(delta);
	draw();
	requestAnimationFrame(loop);
}

document.addEventListener("keydown", event => {
	const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
	if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(key)) event.preventDefault();
	keys.add(key);
	if (key === "e" && !event.repeat) interact();
});

document.addEventListener("keyup", event => {
	const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
	keys.delete(key);
});

window.addEventListener("blur", () => {
	keys.clear();
	touchDirections.clear();
});

document.querySelectorAll("[data-direction]").forEach(button => {
	const direction = button.dataset.direction;
	button.addEventListener("pointerdown", event => {
		event.preventDefault();
		button.setPointerCapture(event.pointerId);
		touchDirections.add(direction);
	});
	["pointerup", "pointercancel", "lostpointercapture"].forEach(type => button.addEventListener(type, () => touchDirections.delete(direction)));
});

document.querySelector("#touch-use").addEventListener("click", interact);
document.querySelector("#restart-button").addEventListener("click", () => setLevel(levelIndex));
document.querySelector("#level-one").addEventListener("click", () => setLevel(0));
document.querySelector("#level-two").addEventListener("click", () => setLevel(1));
resultButton.addEventListener("click", () => {
	if (levelIndex === 0) setLevel(1);
	else setLevel(0, true);
});

setLevel(0);
requestAnimationFrame(loop);
