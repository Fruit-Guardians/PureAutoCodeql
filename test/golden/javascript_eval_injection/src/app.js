const vm = require("vm");

function vulnerable() {
  const code = process.env.USER_CODE;
  return vm.runInNewContext(code);
}

vulnerable();
