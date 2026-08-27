const http = require("http");

function fixed() {
  return http.request("http://example.com/health");
}

fixed();
