"""Build the extension with the portable Zig compiler and CPython import library."""
import subprocess
import sys
import sysconfig
from pathlib import Path
import pybind11

lib = f"python{sys.version_info.major}{sys.version_info.minor}.lib"
subprocess.run([
    sys.executable, "-m", "ziglang", "c++", "-std=c++17", "-shared",
    "-O1", "-DNDEBUG", "-DMS_WIN64", "-I" + sysconfig.get_path("include"),
    "-I" + pybind11.get_include(), "engine.cpp",
    str(Path(sys.base_prefix) / "libs" / lib), "-o", "viva_engine.pyd",
], check=True)
