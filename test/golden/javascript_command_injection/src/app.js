const { exec } = require("child_process");

function vulnerable() {
  const command = process.env.USER_COMMAND;
  exec(command);
}

vulnerable();
