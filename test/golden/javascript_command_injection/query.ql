/**
 * @name Golden JavaScript command injection
 * @description Environment-controlled command reaches child_process.exec.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 9.8
 * @precision high
 * @id pure-auto-codeql/golden-javascript-command-injection
 * @tags security external/cwe/cwe-078
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.dataflow.TaintTracking

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    source = DataFlow::globalVarRef("process").getAPropertyRead("env").getAPropertyRead("USER_COMMAND")
  }

  predicate isSink(DataFlow::Node sink) {
    sink = DataFlow::moduleImport("child_process").getAMemberCall("exec").getArgument(0)
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled command reaches child_process.exec."
