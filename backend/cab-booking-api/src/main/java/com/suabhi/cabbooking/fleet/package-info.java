@org.springframework.modulith.ApplicationModule(
    displayName = "Fleet",
    allowedDependencies = {
        "common::audit",
        "common::exception",
        "identity::principal"
    }
)
package com.suabhi.cabbooking.fleet;
