const vm = require("vm");

function fixed() {
  return vm.runInNewContext("1 + 1");
}

fixed();
