from setuptools import setup
from pybind11.setup_helpers import Pybind11Extension

setup(name="viva-engine", version="1.0", packages=[],
      ext_modules=[Pybind11Extension("viva_engine", ["engine.cpp"], cxx_std=17)])
