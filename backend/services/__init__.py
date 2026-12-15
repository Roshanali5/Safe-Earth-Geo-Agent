"""External data services. Each service returns source and date metadata.

A service never invents a value. On failure it returns an explicit
unavailable status, so the agent can label it honestly instead of showing
a fake empty result.
"""
