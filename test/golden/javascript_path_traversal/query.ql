/**
 * @name Golden JavaScript path traversal
 * @description Environment-controlled path reaches fs.readFileSync.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 7.5
 * @precision high
 * @id pure-auto-codeql/golden-javascript-path-traversal
 * @tags security external/cwe/cwe-022
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.dataflow.TaintTracking

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    source = DataFlow::globalVarRef("process").getAPropertyRead("env").getAPropertyRead("USER_FILE")
  }

  predicate isSink(DataFlow::Node sink) {
    sink = DataFlow::moduleImport("fs").getAMemberCall("readFileSync").getArgument(0)
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled path reaches fs.readFileSync."
