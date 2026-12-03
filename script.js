let inventory = [];
let timeLeft = 90;
let gameOver = false;

const message = document.getElementById("message");
const inventoryDisplay = document.getElementById("inventory");

function say(text) {
  message.textContent = text;
}

function addItem(item) {
  inventory.push(item);
  inventoryDisplay.textContent = inventory.join(", ");
}

document.getElementById("drawer").onclick = function () {
  if (gameOver) return;
  if (!inventory.includes("flashlight")) {
    addItem("flashlight");
    say("You find a flashlight in the drawer. It flickers on.");
  } else {
    say("The drawer is empty now.");
  }
};

document.getElementById("bed").onclick = function () {
  if (gameOver) return;
  if (!inventory.includes("flashlight")) {
    say("Too dark to see under the bed. You need light.");
  } else if (!inventory.includes("key")) {
    addItem("key");
    say("Under the bed, you find a rusty key... and something moves.");
  } else {
    say("You hear breathing under the bed. Leave.");
  }
};

document.getElementById("painting").onclick = function () {
  if (gameOver) return;
  say("The eyes in the painting seem to follow you.");
};

document.getElementById("door").onclick = function () {
  if (gameOver) return;
  if (inventory.includes("key")) {
    say("The key turns. You ESCAPED!");
    gameOver = true;
  } else {
    say("Locked. Something scratches from the other side.");
  }
};