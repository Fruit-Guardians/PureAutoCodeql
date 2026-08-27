const fs = require("fs");

function fixed() {
  fs.readFileSync("safe.txt");
}

fixed();
