const fs = require("fs");

function vulnerable() {
  const path = process.env.USER_FILE;
  fs.readFileSync(path);
}

vulnerable();
