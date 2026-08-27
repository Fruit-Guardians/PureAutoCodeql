/**
 * @name Golden JavaScript SSRF
 * @description Environment-controlled URL reaches http.request.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 8.0
 * @precision high
 * @id pure-auto-codeql/golden-javascript-ssrf
 * @tags security external/cwe/cwe-918
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.dataflow.TaintTracking

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    source = DataFlow::globalVarRef("process").getAPropertyRead("env").getAPropertyRead("USER_URL")
  }

  predicate isSink(DataFlow::Node sink) {
    sink = DataFlow::moduleImport("http").getAMemberCall("request").getArgument(0)
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled URL reaches http.request."
