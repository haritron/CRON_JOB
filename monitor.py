#!/usr/bin/env python3
"""
Cron-Job Health Observability Wrapper CLI - Secure Version (shell=False)
Usage: python3 monitor.py <command> <args...>
"""

import sys
import os
import time
import subprocess
import json
from datetime import datetime

def print_err(msg):
    print(msg, file=sys.stderr)

def main():
    if len(sys.argv) < 2:
        print_err("Usage: python3 monitor.py <command> [args...]")
        sys.exit(1)

    command_args = sys.argv[1:]
    command_str = " ".join(command_args)

    # 1. Validation for Security (Defense in Depth)
    allowed_commands = {'ping', 'node', 'python', 'python3', 'echo', 'dir', 'ls', 'whoami', 'ipconfig', 'git'}
    exec_name = command_args[0]
    base_exec = os.path.basename(exec_name).lower()
    if base_exec.endswith('.exe'):
        base_exec = base_exec[:-4]

    # Check for unauthorized command
    if base_exec not in allowed_commands:
        telemetry = {
            "command": command_str,
            "startTime": datetime.utcnow().isoformat() + "Z",
            "endTime": datetime.utcnow().isoformat() + "Z",
            "durationMs": 0.0,
            "exitCode": -1,
            "stdout": "",
            "stderr": f"Security Error: Command execution blocked. Executable '{exec_name}' is not in the allowlist.",
            "securityAlert": True
        }
        print(json.dumps(telemetry))
        sys.exit(1)

    # Check for command injection characters in arguments
    for arg in command_args:
        for char in [';', '&', '|', '$', '`']:
            if char in arg:
                telemetry = {
                    "command": command_str,
                    "startTime": datetime.utcnow().isoformat() + "Z",
                    "endTime": datetime.utcnow().isoformat() + "Z",
                    "durationMs": 0.0,
                    "exitCode": -1,
                    "stdout": "",
                    "stderr": f"Security Error: Command execution blocked. Prohibited character '{char}' in arguments.",
                    "securityAlert": True
                }
                print(json.dumps(telemetry))
                sys.exit(1)

    # 2. Monotonic high-resolution tracking start
    start_ns = time.perf_counter_ns()
    start_time_iso = datetime.utcnow().isoformat() + "Z"

    # 3. Execute subprocess using shell=False for safety
    try:
        # Run command without shell interpreter
        process = subprocess.Popen(
            command_args,
            shell=False,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )

        stdout, stderr = process.communicate()
        exit_code = process.returncode

    except Exception as e:
        exit_code = -1
        stdout = ""
        stderr = f"Subprocess Launch Failure: {str(e)}"

    # 4. Monotonic high-resolution tracking end
    end_ns = time.perf_counter_ns()
    end_time_iso = datetime.utcnow().isoformat() + "Z"

    # Delta computed in milliseconds
    duration_ms = float(end_ns - start_ns) / 1000000.0

    # 5. Build and print the output telemetry JSON (No database writing!)
    telemetry = {
        "command": command_str,
        "startTime": start_time_iso,
        "endTime": end_time_iso,
        "durationMs": round(duration_ms, 3),
        "exitCode": exit_code,
        "stdout": stdout,
        "stderr": stderr,
        "securityAlert": False
    }

    # Output to stdout as a single JSON line
    print(json.dumps(telemetry))

    # Exit with the target command's actual native return code
    sys.exit(exit_code)

if __name__ == "__main__":
    main()
