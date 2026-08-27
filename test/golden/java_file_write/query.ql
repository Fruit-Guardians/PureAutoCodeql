/**
 * @name Golden Java file write
 * @description Environment-controlled path reaches FileOutputStream.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 7.5
 * @precision high
 * @id pure-auto-codeql/golden-java-file-write
 * @tags security external/cwe/cwe-022
 */

import java
import semmle.code.java.dataflow.DataFlow
import semmle.code.java.dataflow.TaintTracking

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    exists(MethodCall call |
      source.asExpr() = call and
      call.getMethod().hasName("getenv") and
      call.getMethod().getDeclaringType().hasQualifiedName("java.lang", "System")
    )
  }

  predicate isSink(DataFlow::Node sink) {
    exists(ConstructorCall call |
      call.getConstructedType().hasQualifiedName("java.io", "FileOutputStream") and
      sink.asExpr() = call.getArgument(0)
    )
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled path reaches FileOutputStream."
