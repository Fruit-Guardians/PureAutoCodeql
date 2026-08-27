const { exec } = require("child_process");

function fixed() {
  exec("echo safe");
}

fixed();
