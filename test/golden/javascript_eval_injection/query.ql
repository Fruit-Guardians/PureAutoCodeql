/**
 * @name Golden JavaScript eval injection
 * @description Environment-controlled code reaches vm.runInNewContext.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 9.8
 * @precision high
 * @id pure-auto-codeql/golden-javascript-eval-injection
 * @tags security external/cwe/cwe-094
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.dataflow.TaintTracking

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    source = DataFlow::globalVarRef("process").getAPropertyRead("env").getAPropertyRead("USER_CODE")
  }

  predicate isSink(DataFlow::Node sink) {
    sink = DataFlow::moduleImport("vm").getAMemberCall("runInNewContext").getArgument(0)
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled code reaches vm.runInNewContext."
