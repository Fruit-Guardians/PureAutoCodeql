const http = require("http");

function vulnerable() {
  const url = process.env.USER_URL;
  return http.request(url);
}

vulnerable();
