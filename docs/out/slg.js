var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
(function (factory) {
    if (typeof module === "object" && typeof module.exports === "object") {
        var v = factory(require, exports);
        if (v !== undefined) module.exports = v;
    }
    else if (typeof define === "function" && define.amd) {
        define(["require", "exports", "./unify", "./json-trie", "immutable"], factory);
    }
})(function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.ruleDCG = exports.conjDCG = exports.tabledDCG = exports.untabledDCG = exports.liftDCG = exports.grouped = exports.untabled = exports.tabled = exports.blob = exports.facts = exports.debugToArrayQ = exports.debugRunQ = exports.toArrayQ = exports.runQ = exports.rule = exports.looseUnify = exports.unify = exports.clause = exports.clauseN = exports.fresh = exports.freshN = exports.disj = exports.conj = exports.guard = exports.setField = exports.apply = exports.fail = exports.seq = exports.MaxLattice = exports.MinLattice = exports.GrowingSetLattice = exports.AllLattice = exports.AnyLattice = exports.GroupedPredicate = exports.TabledPredicate = exports.UntabledPredicate = exports.BlobEdbPredicate = exports.EdbPredicate = exports.TrieEdbPredicate = void 0;
    var unify_1 = require("./unify");
    var json_trie_1 = require("./json-trie");
    var im = require("immutable");
    var TopLevelScheduler = (function () {
        function TopLevelScheduler() {
            this.processes = [];
            this.globalEnv = { generatorCount: 0, topOfCompletionStack: null, sdgEdges: [] };
        }
        TopLevelScheduler.prototype.push = function (process) {
            this.processes.push(process);
        };
        TopLevelScheduler.prototype.execute = function () {
            var waiters = this.processes;
            var waiter = waiters.pop();
            while (waiter !== void (0)) {
                waiter();
                waiter = waiters.pop();
            }
        };
        TopLevelScheduler.prototype.dependOn = function (_gen) { };
        TopLevelScheduler.prototype.dependNegativelyOn = function (_gen) { };
        return TopLevelScheduler;
    }());
    var Generator = (function () {
        function Generator(scheduler) {
            this.processes = [];
            this.completionListeners = [];
            this.successors = {};
            this.negativeSuccessors = {};
            this.sccIndex = -1;
            this.sccLowLink = -1;
            this.onSccStack = false;
            var gEnv = this.globalEnv = scheduler.globalEnv;
            this.selfId = gEnv.generatorCount++;
            this.directLink = this.selfId;
            this.prevGenerator = gEnv.topOfCompletionStack;
            gEnv.topOfCompletionStack = this;
        }
        Object.defineProperty(Generator.prototype, "isComplete", {
            get: function () { return this.processes === null; },
            enumerable: false,
            configurable: true
        });
        Generator.prototype.cleanup = function () {
            this.processes = null;
            this.successors = null;
            this.negativeSuccessors = null;
        };
        Generator.prototype.push = function (process) {
            this.processes.push(process);
        };
        Generator.prototype.execute = function () {
            var waiter = this.processes.pop();
            while (waiter !== void (0)) {
                waiter();
                if (this.processes === null)
                    return;
                waiter = this.processes.pop();
            }
            return Generator.checkCompletion(this);
        };
        Generator.prototype.dependOn = function (v) {
            this.directLink = Math.min(this.directLink, v.directLink);
            this.successors[v.selfId] = v;
            this.globalEnv.sdgEdges.push([this.selfId, v.selfId]);
        };
        Generator.prototype.dependNegativelyOn = function (v) {
            this.directLink = Math.min(this.directLink, v.directLink);
            this.negativeSuccessors[v.selfId] = v;
            this.globalEnv.sdgEdges.push([this.selfId, v.selfId]);
        };
        Generator.completeScc = function (gen) {
            var index = 0;
            var stack = [];
            var scc = function (g) {
                g.sccIndex = g.sccLowLink = index++;
                stack.push(g);
                g.onSccStack = true;
                var negSuccs = g.negativeSuccessors;
                for (var k in negSuccs) {
                    var w = negSuccs[k];
                    if (w.sccIndex === -1 && !w.isComplete) {
                        scc(w);
                        g.sccLowLink = Math.min(g.sccLowLink, w.sccLowLink);
                    }
                    else if (w.onSccStack) {
                        g.sccLowLink = Math.min(g.sccLowLink, w.sccIndex);
                    }
                }
                var succs = g.successors;
                for (var k in succs) {
                    var w = succs[k];
                    if (w.sccIndex === -1 && !w.isComplete) {
                        scc(w);
                        g.sccLowLink = Math.min(g.sccLowLink, w.sccLowLink);
                    }
                    else if (w.onSccStack) {
                        g.sccLowLink = Math.min(g.sccLowLink, w.sccIndex);
                    }
                }
                if (g.sccLowLink === g.sccIndex) {
                    var sccLen = stack.length;
                    var i = sccLen - 1;
                    for (var gen_1 = stack[i]; gen_1 !== g; gen_1 = stack[--i]) {
                        gen_1.onSccStack = false;
                        gen_1.complete();
                        gen_1.prevGenerator = null;
                    }
                    g.onSccStack = false;
                    g.complete();
                    g.prevGenerator = null;
                    for (var j = i; j < sccLen; ++j) {
                        stack[j].scheduleNegativeResumes();
                    }
                    stack.length = i;
                }
            };
            return scc(gen);
        };
        Generator.isLeader = function (g) {
            var prev = g.prevGenerator;
            while (prev !== null && prev.isComplete) {
                var p = prev.prevGenerator;
                prev.prevGenerator = null;
                prev = p;
            }
            g.prevGenerator = prev;
            var result = [];
            var tos = g.globalEnv.topOfCompletionStack;
            var minLink = g.directLink;
            var lastLink = g.directLink;
            var last = null;
            while (tos !== g) {
                var p = tos.prevGenerator;
                if (tos.isComplete) {
                    if (last !== null) {
                        last.prevGenerator = p;
                    }
                    else {
                        g.globalEnv.topOfCompletionStack = p;
                    }
                    tos.prevGenerator = null;
                }
                else {
                    result.push(tos);
                    last = tos;
                    lastLink = tos.directLink;
                    minLink = Math.min(lastLink, minLink);
                }
                tos = p;
            }
            result.push(g);
            return prev === null || prev.selfId < Math.min(g.directLink, minLink) ? result : null;
        };
        Generator.checkCompletion = function (g) {
            if (g.isComplete)
                return;
            completionLoop: while (true) {
                var cStack = Generator.isLeader(g);
                if (cStack === null)
                    return;
                var len = cStack.length;
                var anyNegativeConsumers = false;
                for (var i = len - 1; i >= 0; --i) {
                    var gen = cStack[i];
                    if (gen.scheduleResumes()) {
                        continue completionLoop;
                    }
                    if (gen.completionListeners.length !== 0)
                        anyNegativeConsumers = true;
                }
                if (anyNegativeConsumers) {
                    var prev = g.prevGenerator;
                    Generator.completeScc(g);
                    g.globalEnv.topOfCompletionStack = prev;
                    return;
                }
                else {
                    var prev = g.prevGenerator;
                    for (var i = len - 1; i >= 0; --i) {
                        var gen = cStack[i];
                        gen.complete();
                        gen.completionListeners = null;
                        gen.prevGenerator = null;
                    }
                    g.globalEnv.topOfCompletionStack = prev;
                    return;
                }
            }
        };
        return Generator;
    }());
    var TableGenerator = (function (_super) {
        __extends(TableGenerator, _super);
        function TableGenerator(scheduler) {
            var _this = _super.call(this, scheduler) || this;
            _this.consumers = [];
            _this.answerSet = json_trie_1.JsonTrieTerm.create();
            _this.table = [];
            return _this;
        }
        TableGenerator.create = function (body, sched, count, s0) {
            var gen = new TableGenerator(sched);
            gen.push(function () { return body(gen)(s0)(function (s) { return gen.insertAnswer(count, s); }); });
            return gen;
        };
        TableGenerator.prototype.consume = function (k) {
            if (this.isComplete) {
                var answers = this.table;
                var len = answers.length;
                for (var i = 0; i < len; ++i) {
                    k(answers[i]);
                }
            }
            else {
                this.consumers.push([0, k]);
            }
        };
        TableGenerator.prototype.consumeNegatively = function (k) {
            var _this = this;
            if (this.isComplete) {
                if (this.table.length === 0)
                    return k();
            }
            else {
                this.completionListeners.push(function () { return _this.table.length === 0 ? k() : void (0); });
            }
        };
        TableGenerator.prototype.consumeToCompletion = function (k, onComplete) {
            if (this.isComplete) {
                var answers = this.table;
                var len = answers.length;
                for (var i = 0; i < len; ++i) {
                    k(answers[i]);
                }
                return onComplete();
            }
            else {
                this.consumers.push([0, k]);
                this.completionListeners.push(onComplete);
            }
        };
        TableGenerator.prototype.scheduleAnswers = function (consumer) {
            var answers = this.table;
            var len = answers.length;
            var start = consumer[0];
            var k = consumer[1];
            for (var i = start; i < len; ++i) {
                k(answers[i]);
            }
            consumer[0] = len;
            return start !== len;
        };
        TableGenerator.prototype.scheduleResumes = function () {
            var cs = this.consumers;
            var len = cs.length;
            var wereUnconsumed = false;
            for (var i = 0; i < len; ++i) {
                if (this.scheduleAnswers(cs[i])) {
                    wereUnconsumed = true;
                }
            }
            return wereUnconsumed;
        };
        TableGenerator.prototype.scheduleNegativeResumes = function () {
            var ncs = this.completionListeners;
            if (ncs === null)
                return;
            var len = ncs.length;
            for (var i = 0; i < len; ++i) {
                ncs[i]();
            }
            this.completionListeners = null;
        };
        TableGenerator.prototype.insertAnswer = function (count, sub) {
            var _this = this;
            if (count === 0) {
                if (this.table.length === 0) {
                    this.table.push([]);
                    this.scheduleResumes();
                    this.complete();
                    return this.scheduleNegativeResumes();
                }
            }
            else {
                var answer_1 = new Array(count);
                for (var i = 0; i < count; ++i) {
                    answer_1[i] = (0, unify_1.groundJson)(sub.lookupById(i), sub);
                }
                this.answerSet.modify(answer_1, function (exists) { if (!exists) {
                    _this.table.push(answer_1);
                } ; return true; });
            }
        };
        TableGenerator.prototype.complete = function () {
            this.consumers = null;
            this.answerSet = null;
            return this.cleanup();
        };
        return TableGenerator;
    }(Generator));
    var TrieEdbPredicate = (function () {
        function TrieEdbPredicate(trie) {
            this.trie = trie;
        }
        TrieEdbPredicate.fromArray = function (rows) {
            var trie = json_trie_1.JsonTrie.create();
            var len = rows.length;
            for (var i = 0; i < len; ++i) {
                trie.insert(rows[i], null);
            }
            return new TrieEdbPredicate(trie);
        };
        TrieEdbPredicate.prototype.match = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) { return _this.trie.matchCont(row, s, k); }; }; };
        };
        TrieEdbPredicate.prototype.notMatch = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) {
                var e_1, _a;
                try {
                    for (var _b = __values(_this.trie.match(row, s)), _c = _b.next(); !_c.done; _c = _b.next()) {
                        var _ = _c.value;
                        return;
                    }
                }
                catch (e_1_1) { e_1 = { error: e_1_1 }; }
                finally {
                    try {
                        if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
                    }
                    finally { if (e_1) throw e_1.error; }
                }
                return k(s);
            }; }; };
        };
        return TrieEdbPredicate;
    }());
    exports.TrieEdbPredicate = TrieEdbPredicate;
    var EdbPredicate = (function () {
        function EdbPredicate(table) {
            this.table = table;
        }
        EdbPredicate.prototype.match = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) {
                var arr = _this.table;
                var len = arr.length;
                for (var i = 0; i < len; ++i) {
                    var s2 = (0, unify_1.matchJson)(row, arr[i], s);
                    if (s2 !== null)
                        k(s2);
                }
            }; }; };
        };
        EdbPredicate.prototype.looseMatch = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) {
                var arr = _this.table;
                var len = arr.length;
                for (var i = 0; i < len; ++i) {
                    var s2 = (0, unify_1.looseMatchJson)(row, arr[i], s);
                    if (s2 !== null)
                        k(s2);
                }
            }; }; };
        };
        EdbPredicate.prototype.notMatch = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) {
                var arr = _this.table;
                var len = arr.length;
                for (var i = 0; i < len; ++i) {
                    var s2 = (0, unify_1.matchJson)(row, arr[i], s);
                    if (s2 !== null)
                        return;
                }
                return k(s);
            }; }; };
        };
        return EdbPredicate;
    }());
    exports.EdbPredicate = EdbPredicate;
    var BlobEdbPredicate = (function () {
        function BlobEdbPredicate(blob) {
            this.blob = blob;
        }
        BlobEdbPredicate.prototype.match = function (row) {
            return this.looseMatch(row);
        };
        BlobEdbPredicate.prototype.modeCheck = function (s, row) {
            var val = row instanceof unify_1.Variable ? s.lookupAsVar(row) : row;
            if (val instanceof unify_1.Variable) {
                throw new Error("BlobEdbPredicate doesn't support unbound variables");
            }
            else {
                var offset = val.offset, length_1 = val.length, values = val.values;
                if (offset === void (0) || length_1 === void (0) || values === void (0)) {
                    throw new Error('BlobEdbPredicate expected { offset, length, values }');
                }
                var offsetVal = offset instanceof unify_1.Variable ? s.lookupAsVar(offset) : offset;
                var lengthVal = length_1 instanceof unify_1.Variable ? s.lookupAsVar(length_1) : length_1;
                var valuesVal = values instanceof unify_1.Variable ? s.lookupAsVar(values) : values;
                if (offsetVal instanceof unify_1.Variable) {
                    throw new Error('BlobEdbPredicate expected offset to be bound');
                }
                if (typeof offsetVal !== 'number') {
                    return null;
                }
                if (!(typeof lengthVal === 'number' || lengthVal instanceof unify_1.Variable)) {
                    return null;
                }
                if (!(valuesVal instanceof unify_1.Variable || valuesVal instanceof ArrayBuffer)) {
                    return null;
                }
                return __assign(__assign({}, val), { offset: offsetVal, length: lengthVal, values: valuesVal });
            }
        };
        BlobEdbPredicate.prototype.looseMatch = function (row) {
            var _this = this;
            return function (_gen) { return function (s) { return function (k) {
                var arr = _this.blob;
                var len = arr.byteLength;
                var result = _this.modeCheck(s, row);
                if (result !== null) {
                    var offset = result.offset, lengthV = result.length, values = result.values;
                    if (lengthV instanceof unify_1.Variable) {
                        s = s.bind(lengthV, len - offset);
                    }
                    var end = typeof lengthV === 'number' ? offset + lengthV : len;
                    if (offset < 0 || end < offset || end > len) {
                        return;
                    }
                    var slice = _this.blob.slice(offset, end);
                    if (values instanceof unify_1.Variable) {
                        k(s.bind(values, slice));
                    }
                    else {
                        var sliceLen = slice.byteLength;
                        var valuesLen = values.byteLength;
                        if (sliceLen === valuesLen) {
                            var sliceView = new Uint8Array(slice);
                            var valuesView = new Uint8Array(values);
                            for (var i = 0; i < sliceLen; ++i) {
                                if (sliceView[i] !== valuesView[i]) {
                                    return;
                                }
                            }
                            k(s);
                        }
                    }
                }
            }; }; };
        };
        BlobEdbPredicate.prototype.notMatch = function (_row) {
            throw new Error('BlobEdbPredicate.notMatch: not yet implemented.');
        };
        return BlobEdbPredicate;
    }());
    exports.BlobEdbPredicate = BlobEdbPredicate;
    var UntabledPredicate = (function () {
        function UntabledPredicate(body) {
            this.body = body;
        }
        UntabledPredicate.prototype.match = function (row) {
            return this.body(row);
        };
        return UntabledPredicate;
    }());
    exports.UntabledPredicate = UntabledPredicate;
    var TabledPredicate = (function () {
        function TabledPredicate(body) {
            this.body = body;
            this.generators = json_trie_1.JsonTrieTerm.create();
        }
        TabledPredicate.prototype.getGenerator = function (row, sched) {
            var _this = this;
            var vs = null;
            var isNew = false;
            var g = this.generators.modifyWithVars(row, function (gen, varMap) {
                vs = varMap.vars;
                if (gen === void (0)) {
                    var t = (0, unify_1.refreshJson)(row, unify_1.Substitution.emptyPersistent());
                    isNew = true;
                    return TableGenerator.create(_this.body(t[0]), sched, vs.length, t[1]);
                }
                else {
                    return gen;
                }
            });
            return [g, vs, isNew];
        };
        TabledPredicate.prototype.match = function (row) {
            var _this = this;
            return function (gen) { return function (s) { return function (k) {
                var t = _this.getGenerator((0, unify_1.groundJson)(row, s), gen);
                var generator = t[0];
                var vs = t[1];
                var len = vs.length;
                var rs = new Array(len);
                gen.dependOn(generator);
                generator.consume(function (cs) {
                    var s2 = s;
                    for (var i = 0; i < len; ++i) {
                        var t_1 = (0, unify_1.refreshJson)(cs[i], s2, vs);
                        s2 = t_1[1];
                        rs[i] = t_1[0];
                    }
                    for (var i = 0; i < len; ++i) {
                        s2 = (0, unify_1.unifyJson)(vs[i], rs[i], s2);
                    }
                    return k(s2);
                });
                if (t[2])
                    return generator.execute();
            }; }; };
        };
        TabledPredicate.prototype.notMatch = function (row) {
            var _this = this;
            return function (gen) { return function (s) { return function (k) {
                var t = _this.getGenerator((0, unify_1.groundJson)(row, s), gen);
                var generator = t[0];
                if (t[1].length !== 0)
                    throw new Error('TabledPredicate.notMatch: negation of non-ground atom (floundering)');
                gen.dependNegativelyOn(generator);
                generator.consumeNegatively(function () { return k(s); });
                if (t[2])
                    return generator.execute();
            }; }; };
        };
        TabledPredicate.prototype.aggregate = function (inject, unit, mult) {
            var _this = this;
            return function (row) {
                return { into: function (result) { return function (gen) { return function (s) { return function (k) {
                        var t = _this.getGenerator((0, unify_1.groundJson)(row, s), gen);
                        var generator = t[0];
                        var vs = t[1];
                        var len = vs.length;
                        var rs = new Array(len);
                        var agg = unit;
                        gen.dependNegativelyOn(generator);
                        generator.consumeToCompletion(function (cs) {
                            var s2 = s;
                            for (var i = 0; i < len; ++i) {
                                var t_2 = (0, unify_1.refreshJson)(cs[i], s2, vs);
                                s2 = t_2[1];
                                rs[i] = t_2[0];
                            }
                            for (var i = 0; i < len; ++i) {
                                s2 = (0, unify_1.unifyJson)(vs[i], rs[i], s2);
                            }
                            agg = mult(agg, inject((0, unify_1.completelyGroundJson)(row, s2)));
                        }, function () {
                            var s2 = (0, unify_1.matchJson)(result, agg, s);
                            if (s2 !== null)
                                return k(s2);
                        });
                        if (t[2])
                            return generator.execute();
                    }; }; }; } };
            };
        };
        TabledPredicate.isNumber = function (t) {
            if (typeof t === 'number')
                return t;
            throw new Error('TabledPredicate.isNumber: expected a number');
        };
        TabledPredicate.prototype.sum = function (row) {
            return this.aggregate(TabledPredicate.isNumber, 0, function (x, y) { return x + y; })(row);
        };
        TabledPredicate.prototype.product = function (row) {
            return this.aggregate(TabledPredicate.isNumber, 1, function (x, y) { return x * y; })(row);
        };
        TabledPredicate.prototype.min = function (row) {
            return this.aggregate(TabledPredicate.isNumber, Number.POSITIVE_INFINITY, Math.min)(row);
        };
        TabledPredicate.prototype.max = function (row) {
            return this.aggregate(TabledPredicate.isNumber, Number.NEGATIVE_INFINITY, Math.max)(row);
        };
        TabledPredicate.prototype.count = function (row) {
            return this.aggregate(function (_) { return 1; }, 0, function (x, y) { return x + y; })(row);
        };
        TabledPredicate.prototype.and = function (row) {
            return this.aggregate(function (x) { return x; }, true, function (x, y) { return x && y; })(row);
        };
        TabledPredicate.prototype.or = function (row) {
            return this.aggregate(function (x) { return x; }, false, function (x, y) { return x || y; })(row);
        };
        return TabledPredicate;
    }());
    exports.TabledPredicate = TabledPredicate;
    var GroupGenerator = (function (_super) {
        __extends(GroupGenerator, _super);
        function GroupGenerator(inject, mult, scheduler) {
            var _this = _super.call(this, scheduler) || this;
            _this.inject = inject;
            _this.mult = mult;
            _this.answerSet = json_trie_1.JsonTrieTerm.create();
            return _this;
        }
        GroupGenerator.create = function (inject, mult, body, sched, count, valVar, s0) {
            var gen = new GroupGenerator(inject, mult, sched);
            gen.push(function () { return body(gen)(s0)(function (s) { return gen.insertAnswer(count, valVar, s); }); });
            return gen;
        };
        GroupGenerator.prototype.consumeToCompletion = function (k, onComplete) {
            var _this = this;
            if (this.isComplete) {
                this.answerSet.entriesCont(k);
                return onComplete();
            }
            else {
                this.completionListeners.push(function () {
                    _this.answerSet.entriesCont(k);
                    return onComplete();
                });
            }
        };
        GroupGenerator.prototype.scheduleResumes = function () {
            return false;
        };
        GroupGenerator.prototype.scheduleNegativeResumes = function () {
            var ncs = this.completionListeners;
            if (ncs === null)
                return;
            var len = ncs.length;
            for (var i = 0; i < len; ++i) {
                ncs[i]();
            }
            this.completionListeners = null;
        };
        GroupGenerator.prototype.insertAnswer = function (count, valVar, sub) {
            var _this = this;
            var answer = new Array(count);
            for (var i = 0; i < count; ++i) {
                answer[i] = (0, unify_1.groundJson)(sub.lookupById(i), sub);
            }
            var val = (0, unify_1.completelyGroundJson)(valVar, sub);
            this.answerSet.modify(answer, function (acc, exists) {
                if (exists) {
                    return _this.mult(acc, _this.inject(val));
                }
                else {
                    return _this.inject(val);
                }
            });
        };
        GroupGenerator.prototype.complete = function () {
            return this.cleanup();
        };
        return GroupGenerator;
    }(Generator));
    var GroupedPredicateGroup = (function () {
        function GroupedPredicateGroup(groups, body) {
            this.groups = groups;
            this.body = body;
        }
        GroupedPredicateGroup.isNumber = function (t) {
            if (typeof t === 'number')
                return t;
            throw new Error('GroupedPredicateGroup.isNumber: expected a number');
        };
        GroupedPredicateGroup.prototype.aggregateInto = function (inject, unit, mult, agg) {
            var _this = this;
            var t1 = (0, unify_1.refreshJson)(this.groups, unify_1.Substitution.emptyPersistent());
            var t = t1[1].freshVar();
            var valVar = t[0];
            var vsLen = t[0].id;
            var rs = new Array(vsLen);
            return function (gen) { return function (s) { return function (k) {
                var generator = GroupGenerator.create(inject, mult, _this.body.apply(null, t1[0])(valVar), gen, vsLen, valVar, t[1]);
                gen.dependNegativelyOn(generator);
                var anyResults = false;
                generator.consumeToCompletion(function (cs, acc) {
                    anyResults = true;
                    var grps = _this.groups;
                    var s2 = s;
                    for (var i = 0; i < vsLen; ++i) {
                        var t_3 = (0, unify_1.refreshJson)(cs[i], s2, grps);
                        s2 = t_3[1];
                        rs[i] = t_3[0];
                    }
                    for (var i = 0; i < vsLen; ++i) {
                        s2 = (0, unify_1.unifyJson)(grps[i], rs[i], s2);
                    }
                    s2 = (0, unify_1.matchJson)(agg, acc, s2);
                    if (s2 !== null)
                        return k(s2);
                }, function () {
                    if (!anyResults) {
                        var s2 = (0, unify_1.matchJson)(agg, unit, s);
                        if (s2 !== null)
                            return k(s2);
                    }
                });
                return generator.execute();
            }; }; };
        };
        GroupedPredicateGroup.prototype.sumInto = function (agg) {
            return this.aggregateInto(GroupedPredicateGroup.isNumber, 0, function (x, y) { return x + y; }, agg);
        };
        GroupedPredicateGroup.prototype.productInto = function (agg) {
            return this.aggregateInto(GroupedPredicateGroup.isNumber, 1, function (x, y) { return x * y; }, agg);
        };
        GroupedPredicateGroup.prototype.minInto = function (agg) {
            return this.aggregateInto(GroupedPredicateGroup.isNumber, Number.POSITIVE_INFINITY, Math.min, agg);
        };
        GroupedPredicateGroup.prototype.maxInto = function (agg) {
            return this.aggregateInto(GroupedPredicateGroup.isNumber, Number.NEGATIVE_INFINITY, Math.max, agg);
        };
        GroupedPredicateGroup.prototype.countInto = function (agg) {
            return this.aggregateInto(function (_) { return 1; }, 0, function (x, y) { return x + y; }, agg);
        };
        GroupedPredicateGroup.prototype.andInto = function (agg) {
            return this.aggregateInto(function (x) { return x; }, true, function (x, y) { return x && y; }, agg);
        };
        GroupedPredicateGroup.prototype.orInto = function (agg) {
            return this.aggregateInto(function (x) { return x; }, false, function (x, y) { return x || y; }, agg);
        };
        return GroupedPredicateGroup;
    }());
    var GroupedPredicate = (function () {
        function GroupedPredicate(body) {
            this.body = body;
            this.generators = json_trie_1.JsonTrieTerm.create();
        }
        GroupedPredicate.prototype.getGenerator = function (row, acc, sched) {
            var _this = this;
            var vs = null;
            var isNew = false;
            var g = this.generators.modifyWithVars(row, function (gen, varMap) {
                vs = varMap.vars;
                if (gen === void (0)) {
                    var t = (0, unify_1.refreshJson)(row, unify_1.Substitution.emptyPersistent());
                    isNew = true;
                    return TableGenerator.create(_this.body.apply(null, t[0])(acc), sched, vs.length, t[1]);
                }
                else {
                    return gen;
                }
            });
            return [g, vs, isNew];
        };
        GroupedPredicate.prototype.match = function (row) {
            var _this = this;
            return function (gen) { return function (s0) { return function (k) {
                var t1 = s0.freshVar();
                var s = t1[1];
                var t = _this.getGenerator((0, unify_1.groundJson)(row, s), t1[0], gen);
                var generator = t[0];
                var vs = t[1];
                var len = vs.length;
                var rs = new Array(len);
                gen.dependOn(generator);
                generator.consume(function (cs) {
                    var s2 = s;
                    for (var i = 0; i < len; ++i) {
                        var t_4 = (0, unify_1.refreshJson)(cs[i], s2, vs);
                        s2 = t_4[1];
                        rs[i] = t_4[0];
                    }
                    for (var i = 0; i < len; ++i) {
                        s2 = (0, unify_1.unifyJson)(vs[i], rs[i], s2);
                    }
                    return k(s2);
                });
                if (t[2])
                    return generator.execute();
            }; }; };
        };
        GroupedPredicate.prototype.notMatch = function (row) {
            var _this = this;
            return function (gen) { return function (s0) { return function (k) {
                var t1 = s0.freshVar();
                var s = t1[1];
                var t = _this.getGenerator((0, unify_1.groundJson)(row, s), t1[0], gen);
                var generator = t[0];
                var vs = t[1];
                if (vs.length !== 0)
                    throw new Error('GroupedPredicate.notMatch: negation of non-ground atom (floundering)');
                gen.dependNegativelyOn(generator);
                generator.consumeNegatively(function () { return k(s); });
                if (t[2])
                    return generator.execute();
            }; }; };
        };
        GroupedPredicate.prototype.groupBy = function () {
            var groups = [];
            for (var _i = 0; _i < arguments.length; _i++) {
                groups[_i] = arguments[_i];
            }
            if (this.body.length !== groups.length)
                throw new Error('GroupedPredicate.groupBy: number of arguments does not match number of groupings');
            return new GroupedPredicateGroup(groups, this.body);
        };
        return GroupedPredicate;
    }());
    exports.GroupedPredicate = GroupedPredicate;
    var LatticeGenerator = (function (_super) {
        __extends(LatticeGenerator, _super);
        function LatticeGenerator(bottom, join, eq, earlyComplete, scheduler) {
            var _this = _super.call(this, scheduler) || this;
            _this.join = join;
            _this.eq = eq;
            _this.earlyComplete = earlyComplete;
            _this.consumers = [];
            _this.accumulator = bottom;
            return _this;
        }
        LatticeGenerator.create = function (bottom, join, eq, body, sched) {
            var gen = new LatticeGenerator(bottom, join, eq, function (_) { return false; }, sched);
            gen.push(function () { return body(gen)(unify_1.Substitution.emptyPersistent(1))(gen.updateAccumulator.bind(gen)); });
            return gen;
        };
        LatticeGenerator.createWithEarlyComplete = function (bottom, join, eq, ec, body, sched) {
            var gen = new LatticeGenerator(bottom, join, eq, ec, sched);
            gen.push(function () { return body(gen)(unify_1.Substitution.emptyPersistent(1))(gen.updateAccumulator.bind(gen)); });
            return gen;
        };
        LatticeGenerator.prototype.consume = function (k) {
            if (this.isComplete) {
                return k(this.accumulator);
            }
            else {
                this.consumers.push([this.accumulator, k]);
                return k(this.accumulator);
            }
        };
        LatticeGenerator.prototype.scheduleNegativeResumes = function () {
            this.completionListeners = null;
        };
        LatticeGenerator.prototype.scheduleResumes = function () {
            var cs = this.consumers;
            var len = cs.length;
            var wereUnconsumed = false;
            for (var i = 0; i < len; ++i) {
                var t = cs[i];
                var old = t[0];
                var l = t[0] = this.join(old, this.accumulator);
                if (!this.eq(old, l)) {
                    wereUnconsumed = true;
                    t[1](l);
                }
            }
            return wereUnconsumed;
        };
        LatticeGenerator.prototype.updateAccumulator = function (newVal) {
            this.accumulator = this.join(this.accumulator, newVal);
            if (this.earlyComplete(this.accumulator)) {
                this.scheduleResumes();
                this.complete();
                return this.scheduleNegativeResumes();
            }
        };
        LatticeGenerator.prototype.complete = function () {
            this.consumers = null;
            return this.cleanup();
        };
        return LatticeGenerator;
    }(Generator));
    var BaseLattice = (function () {
        function BaseLattice(body) {
            this.body = body;
            this.generators = json_trie_1.JsonTrieTerm.create();
        }
        BaseLattice.prototype.join = function (In, Out) {
            var _this = this;
            return { for: function (row) { return _this.forThen(row, function (v, k, s, g) {
                    var val = (0, unify_1.completelyGroundJson)(In, s);
                    var s2 = (0, unify_1.unifyJson)(Out, g.join(v, val), s);
                    if (s2 !== null)
                        return k(s2);
                }); } };
        };
        BaseLattice.prototype.getGenerator = function (row, sched) {
            var _this = this;
            var isNew = false;
            var g = this.generators.modifyWithVars(row, function (gen, varMap) {
                if (varMap.vars.length !== 0)
                    throw new Error('Lattices can only handle fully groundable terms.');
                if (gen === void (0)) {
                    isNew = true;
                    return _this.createGen(_this.body(row), sched);
                }
                else {
                    return gen;
                }
            });
            return [g, isNew];
        };
        BaseLattice.prototype.forThen = function (row, f) {
            var _this = this;
            return function (gen) { return function (s) { return function (k) {
                var t = _this.getGenerator((0, unify_1.groundJson)(row, s), gen);
                var g = t[0];
                gen.dependOn(g);
                g.consume(function (x) { return f(x, k, s, g); });
                if (t[1])
                    return g.execute();
            }; }; };
        };
        return BaseLattice;
    }());
    var AnyLattice = (function (_super) {
        __extends(AnyLattice, _super);
        function AnyLattice(body) {
            return _super.call(this, body) || this;
        }
        AnyLattice.orFn = function (x, y) { return x || y; };
        AnyLattice.eqFn = function (x, y) { return x === y; };
        AnyLattice.fromLP = function (body) {
            return new AnyLattice(function (row) {
                var comp = fresh(function (Q) { return seq(body(row, Q), completelyGround(Q)); });
                return function (gen) { return function (s) { return function (k) { return comp(gen)(s)(k); }; }; };
            });
        };
        AnyLattice.prototype.createGen = function (body, scheduler) {
            return LatticeGenerator.createWithEarlyComplete(false, AnyLattice.orFn, AnyLattice.eqFn, function (x) { return x; }, body, scheduler);
        };
        AnyLattice.prototype.isTrue = function () {
            var _this = this;
            return { for: function (row) { return _this.forThen(row, function (b, k, s) { return b ? k(s) : void (0); }); } };
        };
        return AnyLattice;
    }(BaseLattice));
    exports.AnyLattice = AnyLattice;
    var AllLattice = (function (_super) {
        __extends(AllLattice, _super);
        function AllLattice(body) {
            return _super.call(this, body) || this;
        }
        AllLattice.andFn = function (x, y) { return x && y; };
        AllLattice.eqFn = function (x, y) { return x === y; };
        AllLattice.fromLP = function (body) {
            return new AllLattice(function (row) {
                var comp = fresh(function (Q) { return seq(body(row, Q), completelyGround(Q)); });
                return function (gen) { return function (s) { return function (k) { return comp(gen)(s)(k); }; }; };
            });
        };
        AllLattice.prototype.createGen = function (body, scheduler) {
            return LatticeGenerator.createWithEarlyComplete(true, AllLattice.andFn, AllLattice.eqFn, function (x) { return !x; }, body, scheduler);
        };
        AllLattice.prototype.isFalse = function () {
            var _this = this;
            return { for: function (row) { return _this.forThen(row, function (b, k, s) { return b ? void (0) : k(s); }); } };
        };
        return AllLattice;
    }(BaseLattice));
    exports.AllLattice = AllLattice;
    var GrowingSetLattice = (function (_super) {
        __extends(GrowingSetLattice, _super);
        function GrowingSetLattice(body) {
            return _super.call(this, body) || this;
        }
        GrowingSetLattice.eqFn = function (x, y) { return x.equals(y); };
        GrowingSetLattice.fromLP = function (body) {
            return new GrowingSetLattice(function (row) {
                var comp = fresh(function (Q) { return seq(body(row, Q), completelyGround(Q)); });
                return function (gen) { return function (s) { return function (k) { return comp(gen)(s)(function (x) { return k(im.Set.of(x)); }); }; }; };
            });
        };
        GrowingSetLattice.prototype.createGen = function (body, scheduler) {
            return LatticeGenerator.create(im.Set.of(), function (x, y) { return x.union(y); }, GrowingSetLattice.eqFn, body, scheduler);
        };
        GrowingSetLattice.prototype.contains = function (x) {
            var _this = this;
            return new AnyLattice(function (row) { return _this.forThen(row, function (s, k, sub) { return k(s.contains((0, unify_1.completelyGroundJson)(x, sub))); }); });
        };
        GrowingSetLattice.prototype.size = function () {
            var _this = this;
            return new MaxLattice(function (row) { return _this.forThen(row, function (s, k, _) { return k(s.size); }); });
        };
        return GrowingSetLattice;
    }(BaseLattice));
    exports.GrowingSetLattice = GrowingSetLattice;
    var MinLattice = (function (_super) {
        __extends(MinLattice, _super);
        function MinLattice(body) {
            return _super.call(this, body) || this;
        }
        MinLattice.eqFn = function (x, y) { return x === y; };
        MinLattice.fromLP = function (body) {
            return new MinLattice(function (row) {
                var comp = fresh(function (Q) { return seq(body(row, Q), completelyGround(Q)); });
                return function (gen) { return function (s) { return function (k) { return comp(gen)(s)(k); }; }; };
            });
        };
        MinLattice.prototype.createGen = function (body, scheduler) {
            return LatticeGenerator.create(Number.POSITIVE_INFINITY, Math.min, MinLattice.eqFn, body, scheduler);
        };
        MinLattice.prototype.lessThan = function (threshold) {
            var _this = this;
            return new AnyLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(threshold, s);
                if (typeof t !== 'number')
                    throw new Error('MinLattice.lessThan: expected threshold to be a number');
                return k(n < t);
            }); });
        };
        MinLattice.prototype.lessThanOrEqualTo = function (threshold) {
            var _this = this;
            return new AnyLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(threshold, s);
                if (typeof t !== 'number')
                    throw new Error('MinLattice.lessThanOrEqualTo: expected threshold to be a number');
                return k(n <= t);
            }); });
        };
        MinLattice.prototype.add = function (shift) {
            var _this = this;
            return new MinLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(shift, s);
                if (typeof t !== 'number')
                    throw new Error('MinLattice.add: expected shift to be a number');
                return k(n + t);
            }); });
        };
        MinLattice.prototype.sub = function (shift) {
            var _this = this;
            return new MinLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(shift, s);
                if (typeof t !== 'number')
                    throw new Error('MinLattice.sub: expected shift to be a number');
                return k(n - t);
            }); });
        };
        MinLattice.prototype.negate = function () {
            var _this = this;
            return new MaxLattice(function (row) { return _this.forThen(row, function (n, k, _) { return k(-n); }); });
        };
        return MinLattice;
    }(BaseLattice));
    exports.MinLattice = MinLattice;
    var MaxLattice = (function (_super) {
        __extends(MaxLattice, _super);
        function MaxLattice(body) {
            return _super.call(this, body) || this;
        }
        MaxLattice.eqFn = function (x, y) { return x === y; };
        MaxLattice.fromLP = function (body) {
            return new MaxLattice(function (row) {
                var comp = fresh(function (Q) { return seq(body(row, Q), completelyGround(Q)); });
                return function (gen) { return function (s) { return function (k) { return comp(gen)(s)(k); }; }; };
            });
        };
        MaxLattice.prototype.createGen = function (body, scheduler) {
            return LatticeGenerator.create(Number.NEGATIVE_INFINITY, Math.max, MaxLattice.eqFn, body, scheduler);
        };
        MaxLattice.prototype.greaterThan = function (threshold) {
            var _this = this;
            return new AnyLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(threshold, s);
                if (typeof t !== 'number')
                    throw new Error('MaxLattice.greaterThan: expected threshold to be a number');
                return k(n > t);
            }); });
        };
        MaxLattice.prototype.greaterThanOrEqualTo = function (threshold) {
            var _this = this;
            return new AnyLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(threshold, s);
                if (typeof t !== 'number')
                    throw new Error('MaxLattice.greaterThanOrEqualTo: expected threshold to be a number');
                return k(n >= t);
            }); });
        };
        MaxLattice.prototype.add = function (shift) {
            var _this = this;
            return new MaxLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(shift, s);
                if (typeof t !== 'number')
                    throw new Error('MaxLattice.add: expected shift to be a number');
                return k(n + t);
            }); });
        };
        MaxLattice.prototype.sub = function (shift) {
            var _this = this;
            return new MaxLattice(function (row) { return _this.forThen(row, function (n, k, s) {
                var t = (0, unify_1.groundJson)(shift, s);
                if (typeof t !== 'number')
                    throw new Error('MaxLattice.sub: expected shift to be a number');
                return k(n - t);
            }); });
        };
        MaxLattice.prototype.negate = function () {
            var _this = this;
            return new MinLattice(function (row) { return _this.forThen(row, function (n, k, _) { return k(-n); }); });
        };
        return MaxLattice;
    }(BaseLattice));
    exports.MaxLattice = MaxLattice;
    function seq(m1, m2) {
        return function (gen) { return function (s) { return function (k) { return m1(gen)(s)(function (s) { return m2(gen)(s)(k); }); }; }; };
    }
    exports.seq = seq;
    function fail() {
        return function (_gen) { return function (_s) { return function (_k) { return void (0); }; }; };
    }
    exports.fail = fail;
    function succeedWith(val) {
        return function (_gen) { return function (_s) { return function (k) { return k(val); }; }; };
    }
    function ground(val) {
        return function (_gen) { return function (s) { return function (k) { return k((0, unify_1.groundJson)(val, s)); }; }; };
    }
    function completelyGround(val) {
        return function (_gen) { return function (s) { return function (k) { return k((0, unify_1.completelyGroundJson)(val, s)); }; }; };
    }
    function apply(f) {
        return function (In, Out) { return function (_gen) { return function (s) { return function (k) {
            var result = (0, unify_1.matchJson)(Out, f((0, unify_1.completelyGroundJson)(In, s)), s);
            if (result !== null)
                return k(result);
        }; }; }; };
    }
    exports.apply = apply;
    function applySoft(f) {
        return function (In, Out) { return function (_gen) { return function (s) { return function (k) {
            var result = (0, unify_1.matchJson)(Out, f((0, unify_1.groundJson)(In, s)), s);
            if (result !== null)
                return k(result);
        }; }; }; };
    }
    function setField(field, value) {
        return applySoft(function (x) {
            var _a;
            return (__assign(__assign({}, x), (_a = {}, _a[field] = value, _a)));
        });
    }
    exports.setField = setField;
    function guard(pred) {
        return function (In) { return function (_gen) { return function (s) { return function (k) { return pred((0, unify_1.completelyGroundJson)(In, s)) ? k(s) : void (0); }; }; }; };
    }
    exports.guard = guard;
    function conj() {
        var cs = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            cs[_i] = arguments[_i];
        }
        return function (gen) {
            var len = cs.length;
            var cs2 = new Array(len);
            for (var i = 0; i < len; ++i) {
                cs2[i] = cs[i](gen);
            }
            return function (s) { return function (k) {
                var loop = function (i) { return function (s2) {
                    if (i < len) {
                        return cs2[i](s2)(loop(i + 1));
                    }
                    else {
                        return k(s2);
                    }
                }; };
                return loop(0)(s);
            }; };
        };
    }
    exports.conj = conj;
    function disj() {
        var ds = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            ds[_i] = arguments[_i];
        }
        return function (gen) {
            var ds2 = ds.map(function (d) { return d(gen); });
            return function (s) { return function (k) {
                var _loop_1 = function (i) {
                    var d = ds2[i];
                    gen.push(function () { return d(s)(k); });
                };
                for (var i = ds2.length - 1; i >= 0; --i) {
                    _loop_1(i);
                }
            }; };
        };
    }
    exports.disj = disj;
    function freshN(count, body) {
        return function (gen) { return function (s) { return function (k) {
            var t = s.fresh(count);
            return body.apply(null, t[0])(gen)(t[1])(k);
        }; }; };
    }
    exports.freshN = freshN;
    function fresh(body) {
        return freshN(body.length, body);
    }
    exports.fresh = fresh;
    function clauseN(count, body) {
        return function (gen) { return function (s) { return function (k) {
            var t = s.fresh(count);
            return conj.apply(null, body.apply(null, t[0]))(gen)(t[1])(k);
        }; }; };
    }
    exports.clauseN = clauseN;
    function clause(body) {
        return clauseN(body.length, body);
    }
    exports.clause = clause;
    function unify(x, y) {
        return function (_gen) { return function (s) { return function (k) {
            var s2 = (0, unify_1.unifyJson)(x, y, s);
            if (s2 !== null) {
                return k(s2);
            }
        }; }; };
    }
    exports.unify = unify;
    function looseUnify(x, y) {
        return function (_gen) { return function (s) { return function (k) {
            var s2 = (0, unify_1.looseUnifyJson)(x, y, s);
            if (s2 !== null) {
                return k(s2);
            }
        }; }; };
    }
    exports.looseUnify = looseUnify;
    function rule() {
        var alternatives = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            alternatives[_i] = arguments[_i];
        }
        return disj.apply(null, alternatives.map(function (cs) { return clauseN(cs.length, function () {
            var vs = [];
            for (var _i = 0; _i < arguments.length; _i++) {
                vs[_i] = arguments[_i];
            }
            return cs.apply(null, vs);
        }); }));
    }
    exports.rule = rule;
    function runLP(sched, m, k) {
        return sched.push(function () { return m(sched)(unify_1.Substitution.emptyPersistent())(k); });
    }
    function run(m, k) {
        var sched = new TopLevelScheduler();
        runLP(sched, m, k);
        return sched.execute();
    }
    function runQ(body, k) {
        return run(fresh(function (Q) { return seq(body(Q), ground(Q)); }), k);
    }
    exports.runQ = runQ;
    function toArray(m) {
        var result = [];
        run(m, function (a) { return result.push(a); });
        return result;
    }
    function toArrayQ(body) {
        var results = [];
        runQ(body, function (a) { return results.push(a); });
        return results;
    }
    exports.toArrayQ = toArrayQ;
    function debugRunQ(body, k) {
        var sched = new TopLevelScheduler();
        runLP(sched, fresh(function (Q) { return seq(body(Q), ground(Q)); }), k);
        sched.execute();
        return sched.globalEnv.sdgEdges;
    }
    exports.debugRunQ = debugRunQ;
    function debugToArrayQ(body) {
        var results = [];
        var sdgEdges = debugRunQ(body, function (a) { return results.push(a); });
        return [sdgEdges, results];
    }
    exports.debugToArrayQ = debugToArrayQ;
    function facts(table) {
        return new EdbPredicate(table);
    }
    exports.facts = facts;
    function blob(buffer) {
        return new BlobEdbPredicate(buffer);
    }
    exports.blob = blob;
    function tabled(body) {
        return new TabledPredicate(body);
    }
    exports.tabled = tabled;
    function untabled(body) {
        return new UntabledPredicate(body);
    }
    exports.untabled = untabled;
    function grouped(body) {
        return new GroupedPredicate(body);
    }
    exports.grouped = grouped;
    var UntabledDCGPredicate = (function () {
        function UntabledDCGPredicate(body) {
            this.body = untabled(body);
        }
        UntabledDCGPredicate.prototype.match = function (row) {
            var _this = this;
            return function (Env, InAtt, OutAtt) { return _this.body.match(__spreadArray([Env, InAtt, OutAtt], __read(row), false)); };
        };
        return UntabledDCGPredicate;
    }());
    var TabledDCGPredicate = (function () {
        function TabledDCGPredicate(body) {
            this.body = tabled(body);
        }
        TabledDCGPredicate.prototype.match = function (row) {
            var _this = this;
            return function (Env, InAtt, OutAtt) { return _this.body.match(__spreadArray([Env, InAtt, OutAtt], __read(row), false)); };
        };
        return TabledDCGPredicate;
    }());
    function liftDCG(body) {
        return function (_Env, InAtt, OutAtt) { return conj.apply(null, [
            body,
            unify(InAtt, OutAtt)
        ]); };
    }
    exports.liftDCG = liftDCG;
    function untabledDCG(body) {
        return new UntabledDCGPredicate(function (_a) {
            var _b = __read(_a), Env = _b[0], InAtt = _b[1], OutAtt = _b[2], row = _b.slice(3);
            return body(row)(Env, InAtt, OutAtt);
        });
    }
    exports.untabledDCG = untabledDCG;
    function tabledDCG(body) {
        return new TabledDCGPredicate(function (_a) {
            var _b = __read(_a), Env = _b[0], InAtt = _b[1], OutAtt = _b[2], row = _b.slice(3);
            return body(row)(Env, InAtt, OutAtt);
        });
    }
    exports.tabledDCG = tabledDCG;
    function conjDCG() {
        var cs = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            cs[_i] = arguments[_i];
        }
        var len = cs.length;
        if (len === 0) {
            return function (_Env, InAtt, OutAtt) { return unify(InAtt, OutAtt); };
        }
        else {
            var lastIx_1 = len - 1;
            return function (Env, InAtt, OutAtt) { return freshN(lastIx_1, function () {
                var Atts = [];
                for (var _i = 0; _i < arguments.length; _i++) {
                    Atts[_i] = arguments[_i];
                }
                return conj.apply(null, cs.map(function (c, i) {
                    return c(Env, i === 0 ? InAtt : Atts[i - 1], i === lastIx_1 ? OutAtt : Atts[i]);
                }));
            }); };
        }
    }
    exports.conjDCG = conjDCG;
    function ruleDCG() {
        var alternatives = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            alternatives[_i] = arguments[_i];
        }
        return function (Env, InAtt, OutAtt) { return disj.apply(null, alternatives.map(function (cs) {
            return freshN(cs.length, function () {
                var vs = [];
                for (var _i = 0; _i < arguments.length; _i++) {
                    vs[_i] = arguments[_i];
                }
                return conjDCG.apply(null, cs.apply(null, vs))(Env, InAtt, OutAtt);
            });
        })); };
    }
    exports.ruleDCG = ruleDCG;
});
//# sourceMappingURL=slg.js.map