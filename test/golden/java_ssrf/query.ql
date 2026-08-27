/**
 * @name Golden Java SSRF
 * @description Environment-controlled URL reaches java.net.URL.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 8.0
 * @precision high
 * @id pure-auto-codeql/golden-java-ssrf
 * @tags security external/cwe/cwe-918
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
      call.getConstructedType().hasQualifiedName("java.net", "URL") and
      sink.asExpr() = call.getArgument(0)
    )
  }
}

module Flow = TaintTracking::Global<Config>;
import Flow::PathGraph

from Flow::PathNode source, Flow::PathNode sink
where Flow::flowPath(source, sink)
select sink.getNode(), source, sink, "Environment-controlled URL reaches java.net.URL."
