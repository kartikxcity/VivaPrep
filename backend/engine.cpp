#include <pybind11/pybind11.h>
#include <pybind11/stl.h>
#include <algorithm>
#include <set>
#include <string>
#include <vector>

namespace py = pybind11;
using std::string;
using std::vector;

struct Symbol {
    string name, kind;
    int start, end, first, last;
    int branches = 0, incoming = 0;
    std::set<string> calls, related;

    int priority() const {
        return 4 * incoming + 3 * branches + 2 * int(calls.size()) +
               std::min(last - first, 30) / 3 + (kind == "function" ? 2 : 0);
    }
};

py::object field(py::object node, const char* key) {
    return node.attr("child_by_field_name")(key);
}

string name_of(py::object node) {
    // C++ wraps identifiers in pointer, qualified and function declarators.
    for (int i = 0; i < 16 && !node.is_none(); ++i) {
        auto next = field(node, "declarator");
        if (next.is_none()) next = field(node, "name");
        if (next.is_none()) next = field(node, "field");
        if (next.is_none()) next = field(node, "property");
        if (next.is_none()) return node.attr("text").cast<string>();
        node = next;
    }
    return "";
}

struct Visit {
    py::object node;
    int owner;
};

// Tree-sitter's Python bindings own the parse tree. Keep all traversal and
// ranking here so new grammars only need node mappings in the registry.
py::list analyze(py::object root, py::dict types) {
    vector<Symbol> symbols;
    vector<Visit> stack{{root, -1}};
    const std::set<string> branches = {"if_statement", "for_statement", "while_statement",
        "for_in_statement", "case_statement", "switch_case", "catch_clause",
        "except_clause", "conditional_expression", "enhanced_for_statement"};
    int visited = 0;
    while (!stack.empty()) {
        auto [node, owner] = stack.back();
        stack.pop_back();
        if (++visited > 50000) throw py::value_error("Too many syntax nodes");
        string type = node.attr("type").cast<string>();
        if (types.contains(py::str(type))) {
            string kind = types[py::str(type)].cast<string>();
            string name = name_of(node);
            if (type == "arrow_function" || type == "function_expression")
                name = name_of(field(node.attr("parent"), "name"));
            if (!name.empty() && name.size() <= 120) {
                if (symbols.size() >= 400) throw py::value_error("Too many declarations");
                owner = int(symbols.size());
                symbols.push_back({name, kind, node.attr("start_byte").cast<int>(),
                    node.attr("end_byte").cast<int>(), node.attr("start_point").attr("row").cast<int>() + 1,
                    node.attr("end_point").attr("row").cast<int>() + 1});
            }
        }
        if (owner >= 0) {
            auto& current = symbols[owner];
            if (branches.count(type)) current.branches++;
            if (type == "call" || type == "call_expression" || type == "method_invocation") {
                auto callee = field(node, type == "method_invocation" ? "name" : "function");
                auto name = name_of(callee);
                if (!name.empty() && name.size() < 100) current.calls.insert(name);
            }
        }
        auto children = node.attr("named_children").cast<py::list>();
        for (int i = int(children.size()) - 1; i >= 0; --i)
            stack.push_back({children[i], owner});
    }

    for (auto& caller : symbols) {
        for (auto& target : symbols) {
            if (&caller == &target) continue;
            bool call = caller.calls.count(target.name);
            bool member = caller.kind == "class" && caller.start < target.start && target.end <= caller.end;
            if (call) target.incoming++;
            if (call || member) {
                caller.related.insert(target.name);
                target.related.insert(caller.name);
            }
        }
    }
    std::stable_sort(symbols.begin(), symbols.end(), [](const Symbol& a, const Symbol& b) {
        return a.priority() > b.priority();
    });
    py::list result;
    for (const auto& s : symbols) {
        py::dict row;
        row["name"] = s.name;
        row["kind"] = s.kind;
        row["first"] = s.first;
        row["last"] = s.last;
        row["start"] = s.start;
        row["end"] = s.end;
        row["branches"] = s.branches;
        row["calls"] = vector<string>(s.calls.begin(), s.calls.end());
        row["related"] = vector<string>(s.related.begin(), s.related.end());
        row["priority"] = s.priority();
        result.append(row);
    }
    return result;
}

PYBIND11_MODULE(viva_engine, m) {
    m.def("analyze", &analyze);
}
