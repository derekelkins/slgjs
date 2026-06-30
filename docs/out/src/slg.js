import { Variable, Substitution, groundJson, completelyGroundJson, looseUnifyJson, unifyJson, matchJson, looseMatchJson, refreshJson } from './unify';
import { JsonTrie, JsonTrieTerm } from './json-trie';
import { ELTrie } from './el-trie';
import * as im from 'immutable';
class TopLevelScheduler {
    processes = [];
    globalEnv = {
        generatorCount: 0,
        topOfCompletionStack: null,
        sdgEdges: []
    };
    constructor() { }
    push(process) {
        this.processes.push(process);
    }
    execute() {
        const waiters = this.processes;
        let waiter = waiters.pop();
        while (waiter !== void (0)) {
            waiter();
            waiter = waiters.pop();
        }
    }
    dependOn(_gen) { }
    dependNegativelyOn(_gen) { }
}
class Generator {
    globalEnv;
    processes = [];
    prevGenerator;
    selfId;
    directLink;
    completionListeners = [];
    successors = {};
    negativeSuccessors = {};
    sccIndex = -1;
    sccLowLink = -1;
    onSccStack = false;
    get isComplete() { return this.processes === null; }
    cleanup() {
        this.processes = null;
        this.successors = null;
        this.negativeSuccessors = null;
    }
    constructor(scheduler) {
        const gEnv = this.globalEnv = scheduler.globalEnv;
        this.selfId = gEnv.generatorCount++;
        this.directLink = this.selfId;
        this.prevGenerator = gEnv.topOfCompletionStack;
        gEnv.topOfCompletionStack = this;
    }
    push(process) {
        this.processes.push(process);
    }
    execute() {
        let waiter = this.processes.pop();
        while (waiter !== void (0)) {
            waiter();
            if (this.processes === null)
                return;
            waiter = this.processes.pop();
        }
        return Generator.checkCompletion(this);
    }
    dependOn(v) {
        this.directLink = Math.min(this.directLink, v.directLink);
        this.successors[v.selfId] = v;
        this.globalEnv.sdgEdges.push([this.selfId, v.selfId]);
    }
    dependNegativelyOn(v) {
        this.directLink = Math.min(this.directLink, v.directLink);
        this.negativeSuccessors[v.selfId] = v;
        this.globalEnv.sdgEdges.push([this.selfId, v.selfId]);
    }
    static completeScc(gen) {
        let index = 0;
        const stack = [];
        const scc = (g) => {
            g.sccIndex = g.sccLowLink = index++;
            stack.push(g);
            g.onSccStack = true;
            const negSuccs = g.negativeSuccessors;
            for (const k in negSuccs) {
                const w = negSuccs[k];
                if (w.sccIndex === -1 && !w.isComplete) {
                    scc(w);
                    g.sccLowLink = Math.min(g.sccLowLink, w.sccLowLink);
                }
                else if (w.onSccStack) {
                    g.sccLowLink = Math.min(g.sccLowLink, w.sccIndex);
                }
            }
            const succs = g.successors;
            for (const k in succs) {
                const w = succs[k];
                if (w.sccIndex === -1 && !w.isComplete) {
                    scc(w);
                    g.sccLowLink = Math.min(g.sccLowLink, w.sccLowLink);
                }
                else if (w.onSccStack) {
                    g.sccLowLink = Math.min(g.sccLowLink, w.sccIndex);
                }
            }
            if (g.sccLowLink === g.sccIndex) {
                const sccLen = stack.length;
                let i = sccLen - 1;
                for (let gen = stack[i]; gen !== g; gen = stack[--i]) {
                    gen.onSccStack = false;
                    gen.complete();
                    gen.prevGenerator = null;
                }
                g.onSccStack = false;
                g.complete();
                g.prevGenerator = null;
                for (let j = i; j < sccLen; ++j) {
                    stack[j].scheduleNegativeResumes();
                }
                stack.length = i;
            }
        };
        return scc(gen);
    }
    static isLeader(g) {
        let prev = g.prevGenerator;
        while (prev !== null && prev.isComplete) {
            const p = prev.prevGenerator;
            prev.prevGenerator = null;
            prev = p;
        }
        g.prevGenerator = prev;
        const result = [];
        let tos = g.globalEnv.topOfCompletionStack;
        let minLink = g.directLink;
        let lastLink = g.directLink;
        let last = null;
        while (tos !== g) {
            const p = tos.prevGenerator;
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
    }
    static checkCompletion(g) {
        if (g.isComplete)
            return;
        completionLoop: while (true) {
            const cStack = Generator.isLeader(g);
            if (cStack === null)
                return;
            const len = cStack.length;
            let anyNegativeConsumers = false;
            for (let i = len - 1; i >= 0; --i) {
                const gen = cStack[i];
                if (gen.scheduleResumes()) {
                    continue completionLoop;
                }
                if (gen.completionListeners.length !== 0)
                    anyNegativeConsumers = true;
            }
            if (anyNegativeConsumers) {
                const prev = g.prevGenerator;
                Generator.completeScc(g);
                g.globalEnv.topOfCompletionStack = prev;
                return;
            }
            else {
                const prev = g.prevGenerator;
                for (let i = len - 1; i >= 0; --i) {
                    const gen = cStack[i];
                    gen.complete();
                    gen.completionListeners = null;
                    gen.prevGenerator = null;
                }
                g.globalEnv.topOfCompletionStack = prev;
                return;
            }
        }
    }
}
class TableGenerator extends Generator {
    consumers = [];
    answerSet = JsonTrieTerm.create();
    table = [];
    constructor(scheduler) { super(scheduler); }
    static create(body, sched, count, s0) {
        const gen = new TableGenerator(sched);
        gen.push(() => body(gen)(s0)(s => gen.insertAnswer(count, s)));
        return gen;
    }
    consume(k) {
        if (this.isComplete) {
            const answers = this.table;
            const len = answers.length;
            for (let i = 0; i < len; ++i) {
                k(answers[i]);
            }
        }
        else {
            this.consumers.push([0, k]);
        }
    }
    consumeNegatively(k) {
        if (this.isComplete) {
            if (this.table.length === 0)
                return k();
        }
        else {
            this.completionListeners.push(() => this.table.length === 0 ? k() : void (0));
        }
    }
    consumeToCompletion(k, onComplete) {
        if (this.isComplete) {
            const answers = this.table;
            const len = answers.length;
            for (let i = 0; i < len; ++i) {
                k(answers[i]);
            }
            return onComplete();
        }
        else {
            this.consumers.push([0, k]);
            this.completionListeners.push(onComplete);
        }
    }
    scheduleAnswers(consumer) {
        const answers = this.table;
        const len = answers.length;
        const start = consumer[0];
        const k = consumer[1];
        for (let i = start; i < len; ++i) {
            k(answers[i]);
        }
        consumer[0] = len;
        return start !== len;
    }
    scheduleResumes() {
        const cs = this.consumers;
        const len = cs.length;
        let wereUnconsumed = false;
        for (let i = 0; i < len; ++i) {
            if (this.scheduleAnswers(cs[i])) {
                wereUnconsumed = true;
            }
        }
        return wereUnconsumed;
    }
    scheduleNegativeResumes() {
        const ncs = this.completionListeners;
        if (ncs === null)
            return;
        const len = ncs.length;
        for (let i = 0; i < len; ++i) {
            ncs[i]();
        }
        this.completionListeners = null;
    }
    insertAnswer(count, sub) {
        if (count === 0) {
            if (this.table.length === 0) {
                this.table.push([]);
                this.scheduleResumes();
                this.complete();
                return this.scheduleNegativeResumes();
            }
        }
        else {
            const answer = new Array(count);
            for (let i = 0; i < count; ++i) {
                answer[i] = groundJson(sub.lookupById(i), sub);
            }
            this.answerSet.modify(answer, exists => { if (!exists) {
                this.table.push(answer);
            } ; return true; });
        }
    }
    complete() {
        this.consumers = null;
        this.answerSet = null;
        return this.cleanup();
    }
}
export class TrieEdbPredicate {
    trie;
    constructor(trie) {
        this.trie = trie;
    }
    static fromArray(rows) {
        const trie = JsonTrie.create();
        const len = rows.length;
        for (let i = 0; i < len; ++i) {
            trie.insert(rows[i], null);
        }
        return new TrieEdbPredicate(trie);
    }
    contains(row) {
        return this.trie.contains(row);
    }
    assert(row) {
        this.trie.insert(row, null);
    }
    retract(row) {
        const t = JsonTrie.create();
        t.insert(row, null);
        this.trie.minus(t);
    }
    match(row) {
        return _gen => s => k => this.trie.matchCont(row, s, k);
    }
    notMatch(row) {
        return _gen => s => k => {
            for (const _ of this.trie.match(row, s)) {
                return;
            }
            return k(s);
        };
    }
}
export class ELTrieEdbPredicate {
    trie;
    constructor(trie) {
        this.trie = trie;
    }
    static fromArray(rows) {
        const trie = new ELTrie();
        const len = rows.length;
        for (let i = 0; i < len; ++i) {
            trie.insert(rows[i]);
        }
        return new ELTrieEdbPredicate(trie);
    }
    assert(row) {
        this.trie.insert(row);
    }
    retract(row) {
        this.trie.remove(row);
    }
    match(row) {
        return _gen => s => k => this.trie.matchCont(row, s, k);
    }
    notMatch(row) {
        return _gen => s => k => {
            for (const _ of this.trie.match(row, s)) {
                return;
            }
            return k(s);
        };
    }
}
export class EdbPredicate {
    table;
    constructor(table) {
        this.table = table;
    }
    match(row) {
        return _gen => s => k => {
            const arr = this.table;
            const len = arr.length;
            for (let i = 0; i < len; ++i) {
                const s2 = matchJson(row, arr[i], s);
                if (s2 !== null)
                    k(s2);
            }
        };
    }
    assert(row) {
        const arr = this.table;
        const len = arr.length;
        for (let i = 0; i < len; ++i) {
            const s = matchJson(row, arr[i], Substitution.emptySemiPersistent());
            if (s !== null) {
                return;
            }
        }
        arr.push(row);
    }
    retract(row) {
        const arr = this.table;
        const len = arr.length;
        for (let i = 0; i < len; ++i) {
            const s = matchJson(row, arr[i], Substitution.emptySemiPersistent());
            if (s !== null) {
                arr.splice(i, 1);
            }
        }
    }
    looseMatch(row) {
        return _gen => s => k => {
            const arr = this.table;
            const len = arr.length;
            for (let i = 0; i < len; ++i) {
                const s2 = looseMatchJson(row, arr[i], s);
                if (s2 !== null)
                    k(s2);
            }
        };
    }
    notMatch(row) {
        return _gen => s => k => {
            const arr = this.table;
            const len = arr.length;
            for (let i = 0; i < len; ++i) {
                const s2 = matchJson(row, arr[i], s);
                if (s2 !== null)
                    return;
            }
            return k(s);
        };
    }
}
export class BlobEdbPredicate {
    blob;
    constructor(blob) {
        this.blob = blob;
    }
    match(row) {
        return this.looseMatch(row);
    }
    modeCheck(s, row) {
        const val = row instanceof Variable ? s.lookupAsVar(row) : row;
        if (val instanceof Variable) {
            throw new Error("BlobEdbPredicate doesn't support unbound variables");
        }
        else {
            const { offset, length, values } = val;
            if (offset === void (0) || length === void (0) || values === void (0)) {
                throw new Error('BlobEdbPredicate expected { offset, length, values }');
            }
            const offsetVal = offset instanceof Variable ? s.lookupAsVar(offset) : offset;
            const lengthVal = length instanceof Variable ? s.lookupAsVar(length) : length;
            const valuesVal = values instanceof Variable ? s.lookupAsVar(values) : values;
            if (offsetVal instanceof Variable) {
                throw new Error('BlobEdbPredicate expected offset to be bound');
            }
            if (typeof offsetVal !== 'number') {
                return null;
            }
            if (!(typeof lengthVal === 'number' || lengthVal instanceof Variable)) {
                return null;
            }
            if (!(valuesVal instanceof Variable || valuesVal instanceof ArrayBuffer)) {
                return null;
            }
            return { ...val, offset: offsetVal, length: lengthVal, values: valuesVal };
        }
    }
    looseMatch(row) {
        return _gen => s => k => {
            const arr = this.blob;
            const len = arr.byteLength;
            const result = this.modeCheck(s, row);
            if (result !== null) {
                const { offset, length: lengthV, values } = result;
                if (lengthV instanceof Variable) {
                    s = s.bind(lengthV, len - offset);
                }
                const end = typeof lengthV === 'number' ? offset + lengthV : len;
                if (offset < 0 || end < offset || end > len) {
                    return;
                }
                const slice = this.blob.slice(offset, end);
                if (values instanceof Variable) {
                    k(s.bind(values, slice));
                }
                else {
                    const sliceLen = slice.byteLength;
                    const valuesLen = values.byteLength;
                    if (sliceLen === valuesLen) {
                        const sliceView = new Uint8Array(slice);
                        const valuesView = new Uint8Array(values);
                        for (let i = 0; i < sliceLen; ++i) {
                            if (sliceView[i] !== valuesView[i]) {
                                return;
                            }
                        }
                        k(s);
                    }
                }
            }
        };
    }
    notMatch(_row) {
        throw new Error('BlobEdbPredicate.notMatch: not yet implemented.');
    }
}
export class UntabledPredicate {
    body;
    constructor(body) {
        this.body = body;
    }
    match(row) {
        return this.body(row);
    }
}
export class TabledPredicate {
    body;
    generators = JsonTrieTerm.create();
    constructor(body) {
        this.body = body;
    }
    getGenerator(row, sched) {
        let vs = null;
        let isNew = false;
        const g = this.generators.modifyWithVars(row, (gen, varMap) => {
            vs = varMap.vars;
            if (gen === void (0)) {
                const t = refreshJson(row, Substitution.emptyPersistent());
                isNew = true;
                return TableGenerator.create(this.body(t[0]), sched, vs.length, t[1]);
            }
            else {
                return gen;
            }
        });
        return [g, vs, isNew];
    }
    match(row) {
        return gen => s => k => {
            const t = this.getGenerator(groundJson(row, s), gen);
            const generator = t[0];
            const vs = t[1];
            const len = vs.length;
            const rs = new Array(len);
            gen.dependOn(generator);
            generator.consume(cs => {
                let s2 = s;
                for (let i = 0; i < len; ++i) {
                    const t = refreshJson(cs[i], s2, vs);
                    s2 = t[1];
                    rs[i] = t[0];
                }
                for (let i = 0; i < len; ++i) {
                    s2 = unifyJson(vs[i], rs[i], s2);
                }
                return k(s2);
            });
            if (t[2])
                return generator.execute();
        };
    }
    notMatch(row) {
        return gen => s => k => {
            const t = this.getGenerator(groundJson(row, s), gen);
            const generator = t[0];
            if (t[1].length !== 0)
                throw new Error('TabledPredicate.notMatch: negation of non-ground atom (floundering)');
            gen.dependNegativelyOn(generator);
            generator.consumeNegatively(() => k(s));
            if (t[2])
                return generator.execute();
        };
    }
    aggregate(inject, unit, mult) {
        return row => {
            return { into: result => gen => s => k => {
                    const t = this.getGenerator(groundJson(row, s), gen);
                    const generator = t[0];
                    const vs = t[1];
                    const len = vs.length;
                    const rs = new Array(len);
                    let agg = unit;
                    gen.dependNegativelyOn(generator);
                    generator.consumeToCompletion(cs => {
                        let s2 = s;
                        for (let i = 0; i < len; ++i) {
                            const t = refreshJson(cs[i], s2, vs);
                            s2 = t[1];
                            rs[i] = t[0];
                        }
                        for (let i = 0; i < len; ++i) {
                            s2 = unifyJson(vs[i], rs[i], s2);
                        }
                        agg = mult(agg, inject(completelyGroundJson(row, s2)));
                    }, () => {
                        const s2 = matchJson(result, agg, s);
                        if (s2 !== null)
                            return k(s2);
                    });
                    if (t[2])
                        return generator.execute();
                } };
        };
    }
    static isNumber(t) {
        if (typeof t === 'number')
            return t;
        throw new Error('TabledPredicate.isNumber: expected a number');
    }
    sum(row) {
        return this.aggregate(TabledPredicate.isNumber, 0, (x, y) => x + y)(row);
    }
    product(row) {
        return this.aggregate(TabledPredicate.isNumber, 1, (x, y) => x * y)(row);
    }
    min(row) {
        return this.aggregate(TabledPredicate.isNumber, Number.POSITIVE_INFINITY, Math.min)(row);
    }
    max(row) {
        return this.aggregate(TabledPredicate.isNumber, Number.NEGATIVE_INFINITY, Math.max)(row);
    }
    count(row) {
        return this.aggregate(_ => 1, 0, (x, y) => x + y)(row);
    }
    and(row) {
        return this.aggregate(x => x, true, (x, y) => x && y)(row);
    }
    or(row) {
        return this.aggregate(x => x, false, (x, y) => x || y)(row);
    }
}
class GroupGenerator extends Generator {
    inject;
    mult;
    answerSet = JsonTrieTerm.create();
    constructor(inject, mult, scheduler) {
        super(scheduler);
        this.inject = inject;
        this.mult = mult;
    }
    static create(inject, mult, body, sched, count, valVar, s0) {
        const gen = new GroupGenerator(inject, mult, sched);
        gen.push(() => body(gen)(s0)(s => gen.insertAnswer(count, valVar, s)));
        return gen;
    }
    consumeToCompletion(k, onComplete) {
        if (this.isComplete) {
            this.answerSet.entriesCont(k);
            return onComplete();
        }
        else {
            this.completionListeners.push(() => {
                this.answerSet.entriesCont(k);
                return onComplete();
            });
        }
    }
    scheduleResumes() {
        return false;
    }
    scheduleNegativeResumes() {
        const ncs = this.completionListeners;
        if (ncs === null)
            return;
        const len = ncs.length;
        for (let i = 0; i < len; ++i) {
            ncs[i]();
        }
        this.completionListeners = null;
    }
    insertAnswer(count, valVar, sub) {
        const answer = new Array(count);
        for (let i = 0; i < count; ++i) {
            answer[i] = groundJson(sub.lookupById(i), sub);
        }
        const val = completelyGroundJson(valVar, sub);
        this.answerSet.modify(answer, (acc, exists) => {
            if (exists) {
                return this.mult(acc, this.inject(val));
            }
            else {
                return this.inject(val);
            }
        });
    }
    complete() {
        return this.cleanup();
    }
}
class GroupedPredicateGroup {
    groups;
    body;
    constructor(groups, body) {
        this.groups = groups;
        this.body = body;
    }
    static isNumber(t) {
        if (typeof t === 'number')
            return t;
        throw new Error('GroupedPredicateGroup.isNumber: expected a number');
    }
    aggregateInto(inject, unit, mult, agg) {
        const t1 = refreshJson(this.groups, Substitution.emptyPersistent());
        const t = t1[1].freshVar();
        const valVar = t[0];
        const vsLen = t[0].id;
        const rs = new Array(vsLen);
        return gen => s => k => {
            const generator = GroupGenerator.create(inject, mult, this.body.apply(null, t1[0])(valVar), gen, vsLen, valVar, t[1]);
            gen.dependNegativelyOn(generator);
            let anyResults = false;
            generator.consumeToCompletion((cs, acc) => {
                anyResults = true;
                const grps = this.groups;
                let s2 = s;
                for (let i = 0; i < vsLen; ++i) {
                    const t = refreshJson(cs[i], s2, grps);
                    s2 = t[1];
                    rs[i] = t[0];
                }
                for (let i = 0; i < vsLen; ++i) {
                    s2 = unifyJson(grps[i], rs[i], s2);
                }
                s2 = matchJson(agg, acc, s2);
                if (s2 !== null)
                    return k(s2);
            }, () => {
                if (!anyResults) {
                    const s2 = matchJson(agg, unit, s);
                    if (s2 !== null)
                        return k(s2);
                }
            });
            return generator.execute();
        };
    }
    sumInto(agg) {
        return this.aggregateInto(GroupedPredicateGroup.isNumber, 0, (x, y) => x + y, agg);
    }
    productInto(agg) {
        return this.aggregateInto(GroupedPredicateGroup.isNumber, 1, (x, y) => x * y, agg);
    }
    minInto(agg) {
        return this.aggregateInto(GroupedPredicateGroup.isNumber, Number.POSITIVE_INFINITY, Math.min, agg);
    }
    maxInto(agg) {
        return this.aggregateInto(GroupedPredicateGroup.isNumber, Number.NEGATIVE_INFINITY, Math.max, agg);
    }
    countInto(agg) {
        return this.aggregateInto(_ => 1, 0, (x, y) => x + y, agg);
    }
    andInto(agg) {
        return this.aggregateInto(x => x, true, (x, y) => x && y, agg);
    }
    orInto(agg) {
        return this.aggregateInto(x => x, false, (x, y) => x || y, agg);
    }
}
export class GroupedPredicate {
    body;
    generators = JsonTrieTerm.create();
    constructor(body) {
        this.body = body;
    }
    getGenerator(row, acc, sched) {
        let vs = null;
        let isNew = false;
        const g = this.generators.modifyWithVars(row, (gen, varMap) => {
            vs = varMap.vars;
            if (gen === void (0)) {
                const t = refreshJson(row, Substitution.emptyPersistent());
                isNew = true;
                return TableGenerator.create(this.body.apply(null, t[0])(acc), sched, vs.length, t[1]);
            }
            else {
                return gen;
            }
        });
        return [g, vs, isNew];
    }
    match(row) {
        return gen => s0 => k => {
            const t1 = s0.freshVar();
            const s = t1[1];
            const t = this.getGenerator(groundJson(row, s), t1[0], gen);
            const generator = t[0];
            const vs = t[1];
            const len = vs.length;
            const rs = new Array(len);
            gen.dependOn(generator);
            generator.consume(cs => {
                let s2 = s;
                for (let i = 0; i < len; ++i) {
                    const t = refreshJson(cs[i], s2, vs);
                    s2 = t[1];
                    rs[i] = t[0];
                }
                for (let i = 0; i < len; ++i) {
                    s2 = unifyJson(vs[i], rs[i], s2);
                }
                return k(s2);
            });
            if (t[2])
                return generator.execute();
        };
    }
    notMatch(row) {
        return gen => s0 => k => {
            const t1 = s0.freshVar();
            const s = t1[1];
            const t = this.getGenerator(groundJson(row, s), t1[0], gen);
            const generator = t[0];
            const vs = t[1];
            if (vs.length !== 0)
                throw new Error('GroupedPredicate.notMatch: negation of non-ground atom (floundering)');
            gen.dependNegativelyOn(generator);
            generator.consumeNegatively(() => k(s));
            if (t[2])
                return generator.execute();
        };
    }
    groupBy(...groups) {
        if (this.body.length !== groups.length)
            throw new Error('GroupedPredicate.groupBy: number of arguments does not match number of groupings');
        return new GroupedPredicateGroup(groups, this.body);
    }
}
class LatticeGenerator extends Generator {
    join;
    eq;
    earlyComplete;
    consumers = [];
    accumulator;
    constructor(bottom, join, eq, earlyComplete, scheduler) {
        super(scheduler);
        this.join = join;
        this.eq = eq;
        this.earlyComplete = earlyComplete;
        this.accumulator = bottom;
    }
    static create(bottom, join, eq, body, sched) {
        const gen = new LatticeGenerator(bottom, join, eq, _ => false, sched);
        gen.push(() => body(gen)(Substitution.emptyPersistent(1))(gen.updateAccumulator.bind(gen)));
        return gen;
    }
    static createWithEarlyComplete(bottom, join, eq, ec, body, sched) {
        const gen = new LatticeGenerator(bottom, join, eq, ec, sched);
        gen.push(() => body(gen)(Substitution.emptyPersistent(1))(gen.updateAccumulator.bind(gen)));
        return gen;
    }
    consume(k) {
        if (this.isComplete) {
            return k(this.accumulator);
        }
        else {
            this.consumers.push([this.accumulator, k]);
            return k(this.accumulator);
        }
    }
    scheduleNegativeResumes() {
        this.completionListeners = null;
    }
    scheduleResumes() {
        const cs = this.consumers;
        const len = cs.length;
        let wereUnconsumed = false;
        for (let i = 0; i < len; ++i) {
            const t = cs[i];
            const old = t[0];
            const l = t[0] = this.join(old, this.accumulator);
            if (!this.eq(old, l)) {
                wereUnconsumed = true;
                t[1](l);
            }
        }
        return wereUnconsumed;
    }
    updateAccumulator(newVal) {
        this.accumulator = this.join(this.accumulator, newVal);
        if (this.earlyComplete(this.accumulator)) {
            this.scheduleResumes();
            this.complete();
            return this.scheduleNegativeResumes();
        }
    }
    complete() {
        this.consumers = null;
        return this.cleanup();
    }
}
class BaseLattice {
    body;
    generators = JsonTrieTerm.create();
    constructor(body) {
        this.body = body;
    }
    join(In, Out) {
        return { for: row => this.forThen(row, (v, k, s, g) => {
                const val = completelyGroundJson(In, s);
                const s2 = unifyJson(Out, g.join(v, val), s);
                if (s2 !== null)
                    return k(s2);
            }) };
    }
    getGenerator(row, sched) {
        let isNew = false;
        const g = this.generators.modifyWithVars(row, (gen, varMap) => {
            if (varMap.vars.length !== 0)
                throw new Error('Lattices can only handle fully groundable terms.');
            if (gen === void (0)) {
                isNew = true;
                return this.createGen(this.body(row), sched);
            }
            else {
                return gen;
            }
        });
        return [g, isNew];
    }
    forThen(row, f) {
        return gen => s => k => {
            const t = this.getGenerator(groundJson(row, s), gen);
            const g = t[0];
            gen.dependOn(g);
            g.consume(x => f(x, k, s, g));
            if (t[1])
                return g.execute();
        };
    }
}
export class AnyLattice extends BaseLattice {
    static orFn(x, y) { return x || y; }
    static eqFn(x, y) { return x === y; }
    constructor(body) { super(body); }
    static fromLP(body) {
        return new AnyLattice(row => {
            const comp = fresh(Q => seq(body(row, Q), completelyGround(Q)));
            return gen => s => k => comp(gen)(s)(k);
        });
    }
    createGen(body, scheduler) {
        return LatticeGenerator.createWithEarlyComplete(false, AnyLattice.orFn, AnyLattice.eqFn, x => x, body, scheduler);
    }
    isTrue() {
        return { for: row => this.forThen(row, (b, k, s) => b ? k(s) : void (0)) };
    }
}
export class AllLattice extends BaseLattice {
    static andFn(x, y) { return x && y; }
    static eqFn(x, y) { return x === y; }
    constructor(body) { super(body); }
    static fromLP(body) {
        return new AllLattice(row => {
            const comp = fresh(Q => seq(body(row, Q), completelyGround(Q)));
            return gen => s => k => comp(gen)(s)(k);
        });
    }
    createGen(body, scheduler) {
        return LatticeGenerator.createWithEarlyComplete(true, AllLattice.andFn, AllLattice.eqFn, x => !x, body, scheduler);
    }
    isFalse() {
        return { for: row => this.forThen(row, (b, k, s) => b ? void (0) : k(s)) };
    }
}
export class GrowingSetLattice extends BaseLattice {
    static eqFn(x, y) { return x.equals(y); }
    constructor(body) { super(body); }
    static fromLP(body) {
        return new GrowingSetLattice(row => {
            const comp = fresh(Q => seq(body(row, Q), completelyGround(Q)));
            return gen => s => k => comp(gen)(s)(x => k(im.Set.of(x)));
        });
    }
    createGen(body, scheduler) {
        return LatticeGenerator.create(im.Set.of(), (x, y) => x.union(y), GrowingSetLattice.eqFn, body, scheduler);
    }
    contains(x) {
        return new AnyLattice(row => this.forThen(row, (s, k, sub) => k(s.contains(completelyGroundJson(x, sub)))));
    }
    size() {
        return new MaxLattice(row => this.forThen(row, (s, k, _) => k(s.size)));
    }
}
export class MinLattice extends BaseLattice {
    static eqFn(x, y) { return x === y; }
    constructor(body) { super(body); }
    static fromLP(body) {
        return new MinLattice(row => {
            const comp = fresh(Q => seq(body(row, Q), completelyGround(Q)));
            return gen => s => k => comp(gen)(s)(k);
        });
    }
    createGen(body, scheduler) {
        return LatticeGenerator.create(Number.POSITIVE_INFINITY, Math.min, MinLattice.eqFn, body, scheduler);
    }
    lessThan(threshold) {
        return new AnyLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(threshold, s);
            if (typeof t !== 'number')
                throw new Error('MinLattice.lessThan: expected threshold to be a number');
            return k(n < t);
        }));
    }
    lessThanOrEqualTo(threshold) {
        return new AnyLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(threshold, s);
            if (typeof t !== 'number')
                throw new Error('MinLattice.lessThanOrEqualTo: expected threshold to be a number');
            return k(n <= t);
        }));
    }
    add(shift) {
        return new MinLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(shift, s);
            if (typeof t !== 'number')
                throw new Error('MinLattice.add: expected shift to be a number');
            return k(n + t);
        }));
    }
    sub(shift) {
        return new MinLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(shift, s);
            if (typeof t !== 'number')
                throw new Error('MinLattice.sub: expected shift to be a number');
            return k(n - t);
        }));
    }
    negate() {
        return new MaxLattice(row => this.forThen(row, (n, k, _) => k(-n)));
    }
}
export class MaxLattice extends BaseLattice {
    static eqFn(x, y) { return x === y; }
    constructor(body) { super(body); }
    static fromLP(body) {
        return new MaxLattice(row => {
            const comp = fresh(Q => seq(body(row, Q), completelyGround(Q)));
            return gen => s => k => comp(gen)(s)(k);
        });
    }
    createGen(body, scheduler) {
        return LatticeGenerator.create(Number.NEGATIVE_INFINITY, Math.max, MaxLattice.eqFn, body, scheduler);
    }
    greaterThan(threshold) {
        return new AnyLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(threshold, s);
            if (typeof t !== 'number')
                throw new Error('MaxLattice.greaterThan: expected threshold to be a number');
            return k(n > t);
        }));
    }
    greaterThanOrEqualTo(threshold) {
        return new AnyLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(threshold, s);
            if (typeof t !== 'number')
                throw new Error('MaxLattice.greaterThanOrEqualTo: expected threshold to be a number');
            return k(n >= t);
        }));
    }
    add(shift) {
        return new MaxLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(shift, s);
            if (typeof t !== 'number')
                throw new Error('MaxLattice.add: expected shift to be a number');
            return k(n + t);
        }));
    }
    sub(shift) {
        return new MaxLattice(row => this.forThen(row, (n, k, s) => {
            const t = groundJson(shift, s);
            if (typeof t !== 'number')
                throw new Error('MaxLattice.sub: expected shift to be a number');
            return k(n - t);
        }));
    }
    negate() {
        return new MinLattice(row => this.forThen(row, (n, k, _) => k(-n)));
    }
}
export function andThen(m, f) {
    return gen => s => k => m(gen)(s)(a => f(a)(gen)(s)(k));
}
export function seq(m1, m2) {
    return gen => s => k => m1(gen)(s)(s => m2(gen)(s)(k));
}
export function fail() {
    return _gen => _s => _k => void (0);
}
export function succeedWith(val) {
    return _gen => _s => k => k(val);
}
export function succeed() {
    return _ => s => k => k(s);
}
export function ground(val) {
    return _gen => s => k => k(groundJson(val, s));
}
export function completelyGround(val) {
    return _gen => s => k => k(completelyGroundJson(val, s));
}
export function apply(f) {
    return (In, Out) => _gen => s => k => {
        const result = matchJson(Out, f(completelyGroundJson(In, s)), s);
        if (result !== null)
            return k(result);
    };
}
function applySoft(f) {
    return (In, Out) => _gen => s => k => {
        const result = matchJson(Out, f(groundJson(In, s)), s);
        if (result !== null)
            return k(result);
    };
}
export function setField(field, value) {
    return applySoft((x) => ({ ...x, [field]: value }));
}
export function guard(pred) {
    return In => _gen => s => k => pred(completelyGroundJson(In, s)) ? k(s) : void (0);
}
export function conj(...cs) {
    return gen => {
        const len = cs.length;
        const cs2 = new Array(len);
        for (let i = 0; i < len; ++i) {
            cs2[i] = cs[i](gen);
        }
        return s => k => {
            const loop = (i) => (s2) => {
                if (i < len) {
                    return cs2[i](s2)(loop(i + 1));
                }
                else {
                    return k(s2);
                }
            };
            return loop(0)(s);
        };
    };
}
export function disj(...ds) {
    return gen => {
        const ds2 = ds.map(d => d(gen));
        return s => k => {
            for (let i = ds2.length - 1; i >= 0; --i) {
                const d = ds2[i];
                gen.push(() => d(s)(k));
            }
        };
    };
}
export function freshN(count, body) {
    return gen => s => k => {
        const t = s.fresh(count);
        return body.apply(null, t[0])(gen)(t[1])(k);
    };
}
export function fresh(body) {
    return freshN(body.length, body);
}
export function freshen(t, body) {
    return gen => s => k => {
        const [t2, s2] = refreshJson(t, s);
        body(t2)(gen)(s2)(k);
    };
}
export function clauseN(count, body) {
    return gen => s => k => {
        const t = s.fresh(count);
        return conj.apply(null, body.apply(null, t[0]))(gen)(t[1])(k);
    };
}
export function clause(body) {
    return clauseN(body.length, body);
}
export function transitiveClosure(r) {
    const tr = tabled(([X, Y]) => rule(() => [r(X, Y)], (Z) => [tr.match([X, Z]), tr.match([Z, Y])]));
    return (x, y) => tr.match([x, y]);
}
export function once(m) {
    return gen => s => k => {
        let hasSucceeded = false;
        m(gen)(s)(a => {
            if (hasSucceeded) {
                return;
            }
            hasSucceeded = true;
            k(a);
        });
    };
}
export function unify(x, y) {
    return _gen => s => k => {
        const s2 = unifyJson(x, y, s);
        if (s2 !== null) {
            return k(s2);
        }
    };
}
export function unificationAsFailure(x, y) {
    return _gen => s => k => {
        const s2 = unifyJson(x, y, s);
        if (s2 === null) {
            return k(s);
        }
    };
}
export function looseUnify(x, y) {
    return _gen => s => k => {
        const s2 = looseUnifyJson(x, y, s);
        if (s2 !== null) {
            return k(s2);
        }
    };
}
export function rule(...alternatives) {
    return disj.apply(null, alternatives.map(cs => clauseN(cs.length, (...vs) => cs.apply(null, vs))));
}
function runLP(sched, m, k) {
    return sched.push(() => m(sched)(Substitution.emptyPersistent())(k));
}
export function run(m, k) {
    const sched = new TopLevelScheduler();
    runLP(sched, m, k);
    return sched.execute();
}
export function runQ(body, k) {
    return run(fresh(Q => seq(body(Q), ground(Q))), k);
}
export function toArray(m) {
    const result = [];
    run(m, a => result.push(a));
    return result;
}
export function atMostOnce(m, k) {
    let hasSucceeded = false;
    run(m, a => {
        if (hasSucceeded) {
            throw 'atMostOnce executed more than once';
        }
        hasSucceeded = true;
        k(a);
    });
}
export function atLeastOnce(m, k) {
    let hasSucceeded = false;
    run(m, a => {
        hasSucceeded = true;
        k(a);
    });
    if (!hasSucceeded) {
        throw "atLeastOnce didn't return a value";
    }
}
export function exactlyOnce(m, k) {
    let hasSucceeded = false;
    run(m, a => {
        if (hasSucceeded) {
            throw 'exactlyOnce executed more than once';
        }
        hasSucceeded = true;
        k(a);
    });
    if (!hasSucceeded) {
        throw "exactlyOnce didn't return a value";
    }
}
export function expectSingle(m) {
    let result;
    exactlyOnce(m, a => { result = a; });
    return result;
}
export function single(m) {
    let result;
    const gensym = Symbol('single');
    try {
        atLeastOnce(m, a => { result = a; throw gensym; });
    }
    catch (e) {
        if (e !== gensym) {
            throw e;
        }
    }
    return result;
}
export function toArrayQ(body) {
    const results = [];
    runQ(body, a => results.push(a));
    return results;
}
export function debugRunQ(body, k) {
    const sched = new TopLevelScheduler();
    runLP(sched, fresh(Q => seq(body(Q), ground(Q))), k);
    sched.execute();
    return sched.globalEnv.sdgEdges;
}
export function debugToArrayQ(body) {
    const results = [];
    const sdgEdges = debugRunQ(body, a => results.push(a));
    return [sdgEdges, results];
}
export function facts(table) {
    return new EdbPredicate(table);
}
export function blob(buffer) {
    return new BlobEdbPredicate(buffer);
}
export function tabled(body) {
    return new TabledPredicate(body);
}
export function untabled(body) {
    return new UntabledPredicate(body);
}
export function grouped(body) {
    return new GroupedPredicate(body);
}
export function wrap(before, after) {
    return gen => s => k => {
        const a = before();
        gen.push(() => after(a));
        k(s);
    };
}
class UntabledDCGPredicate {
    body;
    constructor(body) {
        this.body = untabled(body);
    }
    match(row) {
        return (Env, InAtt, OutAtt) => this.body.match([Env, InAtt, OutAtt, ...row]);
    }
}
class TabledDCGPredicate {
    body;
    constructor(body) {
        this.body = tabled(body);
    }
    match(row) {
        return (Env, InAtt, OutAtt) => this.body.match([Env, InAtt, OutAtt, ...row]);
    }
}
export function liftDCG(body) {
    return (_Env, InAtt, OutAtt) => conj.apply(null, [
        body,
        unify(InAtt, OutAtt)
    ]);
}
export function untabledDCG(body) {
    return new UntabledDCGPredicate(([Env, InAtt, OutAtt, ...row]) => body(row)(Env, InAtt, OutAtt));
}
export function tabledDCG(body) {
    return new TabledDCGPredicate(([Env, InAtt, OutAtt, ...row]) => body(row)(Env, InAtt, OutAtt));
}
export function conjDCG(...cs) {
    const len = cs.length;
    if (len === 0) {
        return (_Env, InAtt, OutAtt) => unify(InAtt, OutAtt);
    }
    else {
        const lastIx = len - 1;
        return (Env, InAtt, OutAtt) => freshN(lastIx, (...Atts) => conj.apply(null, cs.map((c, i) => c(Env, i === 0 ? InAtt : Atts[i - 1], i === lastIx ? OutAtt : Atts[i]))));
    }
}
export function ruleDCG(...alternatives) {
    return (Env, InAtt, OutAtt) => disj.apply(null, alternatives.map(cs => freshN(cs.length, (...vs) => conjDCG.apply(null, cs.apply(null, vs))(Env, InAtt, OutAtt))));
}
//# sourceMappingURL=slg.js.map