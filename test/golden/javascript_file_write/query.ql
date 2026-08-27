/**
 * @name Golden JavaScript file write
 * @description Environment-controlled path reaches fs.writeFileSync.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 7.5
 * @precision high
 * @id pure-auto-codeql/golden-javascript-file-write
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
    sink = DataFlow::moduleImport("fs").getAMemberCall("writeFileSync").getArgument(0)
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled path reaches fs.writeFileSync."
