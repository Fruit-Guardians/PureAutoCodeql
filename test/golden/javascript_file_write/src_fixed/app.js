const fs = require("fs");

function fixed() {
  fs.writeFileSync("safe.txt", "user data");
}

fixed();
