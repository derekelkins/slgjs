import { Variable, Substitution, Json, completelyGroundJson, primitiveObjects } from './unify'

// A trie data structure inspired by Exclusion Logic.

type ELTrieNode
    = { type: '.', children: ELTrieRoot }
    | { type: '!', key: string, child: ELTrieNode }
    | null;

type ELTrieRoot = { [key: string]: ELTrieNode };

function asJson(node: ELTrieNode): Json {
    if (node === null) { return null; }
    const result: Json = {};
    if (node.type === '.') {
        for (const key in node.children) {
            result[key] = asJson(node.children[key]);
        }
    } else { // node.type === '!'
        result[node.key] = asJson(node.child);
    }
}

/**
 * TODO
 */
export type PathComponent<A> = { type: '.' | '!', key: A };

/**
 * TODO
 */
export type VarOrVal = string | Variable;

/**
 * TODO
 */
export type Query<A> = [A, Array<PathComponent<A>>];

/**
 * TODO
 */
export type Sentence = Query<string>;

/**
 * TODO
 */
export type Pattern = Query<VarOrVal>;

function componentFromString(s: string, start: number = 0): number | null {
    const len = s.length;
    if (start >= len) { return null; }
    let inString = s.charAt(start) === '"' ? (++start, true) : false;
    for (let i = start; i < len; ++i) {
        const c = s.charAt(i);
        if (!inString && (c === '.' || c === '!')) {
            return i;
        }
        if (c === '"') {
            ++i;
            if (inString && (i == len || s.charAt(i) === '.' || s.charAt(i) === '!')) {
                return i;
            } else {
                return null;
            }
        }
        if (c === '\\') {
            ++i;
            if (inString && (s.charAt(i) === '"' || s.charAt(i) === '\\')) {
                continue;
            }
            return null;
        }
    }
    return len;
}

/**
 * TODO
 */
export function sentenceFromString(s: string): Sentence | null {
    let start = componentFromString(s);
    if (start === null) { return null; }
    const first = s.slice(0, start);
    const len = s.length;
    const rest: Array<PathComponent<string>> = [];
    while (start !== len) {
        const type = s.charAt(start) as '.'|'!';
        ++start;
        const ix = componentFromString(s, start);
        if (ix === null) { return null; }
        const c = s.slice(start, ix);
        rest.push({ type, key: c.charAt(0) === '"' ? JSON.parse(c) : c });
        start = ix;
    }
    return [first, rest];
}

function escapeComponent(c: string): string {
    return /\s|\.|!|"/.test(c) ? JSON.stringify(c) : c;
}

/**
 * TODO
 */
export function pprintSentence(s: Sentence): string {
    let acc = escapeComponent(s[0]);
    for (const c of s[1]) {
        acc += c.type + escapeComponent(c.key);
    }
    return acc;
}

/**
 * TODO
 */
export type Bindings = { [key: string]: Variable };

/**
 * TODO
 */
export function patternFromString(s: string, bindings: Bindings): Pattern | null {
    const pattern = sentenceFromString(s);
    if (pattern === null) { return null; }
    const regex = /^[A-Z]/;
    let id = 0;
    if (regex.test(pattern[0])) {
        const v = new Variable(id++);
        bindings[pattern[0]] = v;
        pattern[0] = v as any; // Changing type of pattern here.
    }
    const rest = pattern[1];
    for (let i = 0; i < rest.length; ++i) {
        const key = rest[i].key;
        if (regex.test(key)) {
            if (key in bindings) {
                rest[i].key = bindings[key] as any; // Changing type of pattern here.
            } else {
                const v = new Variable(id++);
                bindings[key] = v;
                rest[i].key = v as any; // Changing type of pattern here.
            }
        }
    }
    return pattern;
}

/**
 * TODO
 */
export function pprintPattern(s: Pattern): string {
    let acc = s[0] instanceof Variable ? `V${s[0].id}` : escapeComponent(s[0]);
    for (const c of s[1]) {
        acc += c.type + (c.key instanceof Variable ? `V${c.key.id}` : escapeComponent(c.key));
    }
    return acc;
}

/**
 * TODO
 */
export interface ReadOnlyELTrie {
    includes(s: Sentence): boolean;
    enumerate(): Iterable<Sentence>;
    enumerateSubtrie(s: Sentence): Iterable<Sentence>;
    match(pat: Pattern, sub: Substitution<string>): Iterable<Substitution<string>>;
    matchCont(pat: Pattern, sub: Substitution<string>, k: (s: Substitution<string>) => void): void;
    prefix(s: Sentence): ReadOnlyELTrie;
    clone(): ELTrie;
    dump(): string;
}

/**
 * TODO
 */
export class ELTrie implements ReadOnlyELTrie {
    constructor(private readonly trie: ELTrieRoot = {}) {}

    private static updateNode(parent: ELTrieNode, key: string, node: ELTrieNode): void {
        if (parent === null) {
            throw 'ELTrie.updateNode on null';
        }
        if (node !== null) {
            if (parent.type === '.') {
                parent.children[key] = node;
            } else {
                parent.key = key;
                parent.child = node;
            }
        } else {
            if (parent.type === '.' && !(key in parent.children)) {
                parent.children[key] = null;
            } else if (parent.type === '!' && parent.key !== key) {
                parent.key = key;
                parent.child = null;
            }
        }
    }

    /**
     * TODO
     */
    insert(row: Sentence): void {
        const root: ELTrieRoot = this.trie;
        let k = row[0];
        let parentNode: ELTrieNode = { type: '.', children: root };
        let curr = root[k];
        for (const c of row[1]) {
            if (c.type === '.') {
                if (curr === null || curr === undefined) {
                    const newNode: ELTrieNode = { type: '.', children: {} };
                    ELTrie.updateNode(parentNode, k, newNode);
                    parentNode = newNode;
                } else if (curr.type === '!') {
                    const children: ELTrieRoot = { [curr.key]: curr.child };
                    const newNode: ELTrieNode = { type: '.', children };
                    ELTrie.updateNode(parentNode, k, newNode);
                    parentNode = newNode;
                    curr = children[c.key];
                } else {
                    parentNode = curr;
                    curr = curr.children[c.key];
                }
                k = c.key;
            } else { // c.type === '!'
                if (curr === null || curr === undefined) {
                    const newNode: ELTrieNode = { type: '!', key: c.key, child: null };
                    ELTrie.updateNode(parentNode, k, newNode);
                    parentNode = newNode;
                } else if (curr.type === '.') {
                    const newNode: ELTrieNode = { type: '!', key: c.key, child: curr.children[c.key] };
                    ELTrie.updateNode(parentNode, k, newNode);
                    parentNode = newNode;
                    curr = newNode.child;
                } else { // curr.type === '!'
                    parentNode = curr;
                    curr = curr.key === c.key ? curr.child : null;
                }
                k = c.key;
            }
        }
        ELTrie.updateNode(parentNode, k, null);
    }

    /**
     * TODO
     */
    remove(row: Sentence): void {
        let parent = this.trie;
        let k = row[0];
        let curr = parent[k];
        for (const c of row[1]) {
            if (curr === undefined || curr === null) { return; }
            if (curr.type === '.') {
                parent = curr.children;
                k = c.key;
                curr = parent[k];
            } else { // curr.type === '!'
                if (c.key !== curr.key) { return; }
                curr = curr.child;
            }
        }
        delete parent[k];
    }

    /**
     * TODO
     */
    // TODO: Optimize.
    minus(other: ReadOnlyELTrie): void {
        for (const s of other.enumerate()) {
            this.remove(s);
        }
    }

    /**
     * Returns whether s is in the trie or not.
     * @param s The sentence whose membership within the trie is being checked.
     * @returns true if s is in the trie
     */
    includes(s: Sentence): boolean {
        let curr = this.trie[s[0]];
        if (curr === undefined) { return false; }
        for (const c of s[1]) {
            if (curr === undefined || curr === null) { return false; }
            if (curr.type === '.') {
                if (c.type === '.') {
                    curr = curr.children[c.key];
                } else { // c.type === '!'
                    if (Object.keys(curr.children).length !== 1) { return false; }
                    curr = curr.children[c.key];
                }
            } else { // curr.type === '!'
                if (curr.key !== c.key) { return false; }
                curr == curr.child;
            }
        }
        return curr !== undefined;
    }

    /**
     *
     */
    // TODO: Optimize or make unnecessary. The issue is merge mutates its argument.
    clone(): ELTrie {
        const result = new ELTrie();
        for (const s of this.enumerate()) {
            result.insert(s);
        }
        return result;
    }

    // This should be considered as consuming other.
    merge(other: ELTrie): void {
        for (const rKey in other.trie) {
            ELTrie.mergeRec(n => this.trie[rKey] = n!, this.trie[rKey], other.trie[rKey]);
        }
    }

    private static mergeRec(
        update: (node: ELTrieNode | undefined) => void,
        thisNode: ELTrieNode | undefined,
        otherNode: ELTrieNode,
    ): void {
        if (thisNode === undefined || thisNode === null) {
            update(otherNode);
            return;
        }
        if (otherNode === null) { return; }
        if (thisNode.type === '!') {
            if (otherNode.type === '!') {
                if (thisNode.key === otherNode.key) {
                    ELTrie.mergeRec(n => thisNode.child = n!, thisNode.child, otherNode.child);
                } else {
                    update(otherNode);
                }
            } else { // otherNode.type === '.'
                const rKey = thisNode.key;
                const otherChild = otherNode.children[rKey];
                if (otherChild === undefined) {
                    // NOTE: This is the only place where otherNode is directly mutated.
                    otherNode.children[rKey] = thisNode.child;
                }
                update(otherNode);
            }
        } else { // thisNode.type === '.'
            if (otherNode.type === '!') {
                update(otherNode);
            } else { // otherNode.type === '.'
                const otherChildren = otherNode.children;
                const thisChildren = thisNode.children;
                for (const rKey in otherChildren) {
                    ELTrie.mergeRec(
                        n => thisChildren[rKey] = n!,
                        thisChildren[rKey],
                        otherChildren[rKey]
                    );
                }
            }
        }
    }

    // This should be considered as consuming s.
    prefix(s: Sentence): ELTrie {
        let subTrie: ELTrieNode = { type: '.', children: this.trie };
        const cs = s[1];
        for (let i = cs.length - 1; i >= 0; --i) {
            const c = cs[i];
            if (c.type === '.') {
                subTrie = { type: '.', children: { [c.key]: subTrie } };
            } else { // c.type === '!'
                subTrie = { type: '!', key: c.key, child: subTrie };
            }
        }
        return new ELTrie({ [s[0]]: subTrie });
    }

    *enumerate(): Iterable<Sentence> {
        const thisTrie = this.trie;
        for (const k in thisTrie) {
            for (const ks of ELTrie.enumerateRec([], thisTrie[k])) {
                yield [k, ks];
            }
        }
    }

    private static *enumerateRec(
        ks: Array<PathComponent<string>>,
        curr: ELTrieNode
    ): Iterable<Array<PathComponent<string>>> {
        if (curr === null) {
            yield ks.slice();
            return;
        }
        if (curr.type === '.') {
            for (const k in curr.children) {
                ks.push({ type: '.', key: k });
                yield* ELTrie.enumerateRec(ks, curr.children[k]);
                ks.pop();
            }
        } else {
            ks.push({ type: '!', key: curr.key });
            yield* ELTrie.enumerateRec(ks, curr.child);
            ks.pop();
        }
    }

    *enumerateSubtrie(s: Sentence): Iterable<Sentence> {
        const subtrie = this.findSubtrie(s);
        if (subtrie === null) { return; }
        for (const pcs of ELTrie.enumerateRec([], subtrie)) {
            yield [pcs[0].key, pcs.slice(1)];
        }
    }

    subtrieAsJson(s: Sentence): Json {
        const subtrie = this.findSubtrie(s);
        return asJson(subtrie);
    }

    private findSubtrie(s: Sentence): ELTrieNode {
        let curr = this.trie[s[0]];
        if (curr === undefined) { return null; }
        for (const c of s[1]) {
            if (curr === null) { break; }
            if (curr.type === '.') {
                curr = curr.children[c.key];
                if (curr === undefined) { return null; }
            } else { // curr.type === '!'
                if (curr.key === c.key) {
                    curr = curr.child;
                } else {
                    return null;
                }
            }
        }
        return curr;
    }

    /**
     * TODO
     */
    dump(): string {
        return Array.from(this.enumerate()).map(pprintSentence).join('\n');
    }

    /**
     * TODO
     */
    *match(pat: Pattern, sub: Substitution<string>): Iterable<Substitution<string>> {
        const root = this.trie;
        const kv = pat[0] instanceof Variable ? sub.lookupAsVar(pat[0]) : pat[0];
        if (kv instanceof Variable) {
            for (const k of Object.keys(root)) {
                yield* ELTrie.matchRec(pat[1], 0, sub.bind(kv, k), root[k]);
            }
        } else {
            const curr: ELTrieNode = root[kv];
            if (curr === undefined) {
                return;
            } else {
                yield* ELTrie.matchRec(pat[1], 0, sub, curr);
            }
        }
    }

    private static *matchRec(
        row: Array<PathComponent<VarOrVal>>,
        ix: number,
        sub: Substitution<string>,
        curr: ELTrieNode
    ): Iterable<Substitution<string>> {
        if (ix >= row.length) {
            yield sub;
            return;
        }
        if (curr === undefined || curr === null) { return; }

        const type = row[ix].type;
        const kv = row[ix].key instanceof Variable ? sub.lookupAsVar(row[ix].key) : row[ix].key;
        if (kv instanceof Variable) {
            if (curr.type === '!') {
                yield* ELTrie.matchRec(row, ix+1, sub.bind(kv, curr.key), curr.child);
            } else {
                const children = curr.children;
                const keys = Object.keys(children);
                if (type === '!' && keys.length !== 1) {
                    return;
                }
                for (const k of keys) {
                    yield* ELTrie.matchRec(row, ix+1, sub.bind(kv, k), children[k]);
                }
            }
        } else {
            if (curr.type === '.') {
                const next = curr.children[kv];
                if (next === undefined || type === '!' && Object.keys(curr.children).length !== 1) {
                    return;
                }
                yield* ELTrie.matchRec(row, ix+1, sub, next);
            } else if (kv === curr.key) { // curr.type === '!'
                yield* ELTrie.matchRec(row, ix+1, sub, curr.child);
            }
        }
    }

    /**
     * TODO
     */
    matchCont(pat: Pattern, sub: Substitution<string>, k: (s: Substitution<string>) => void): void {
        let root = this.trie;
        let kv = pat[0] instanceof Variable ? sub.lookupAsVar(pat[0]) : pat[0];
        if (kv instanceof Variable) {
            for (const key of Object.keys(root)) {
                ELTrie.matchContRec(pat[1], 0, sub.bind(kv, key), root[key], k);
            }
        } else {
            const curr: ELTrieNode = root[kv];
            if (curr === undefined) {
                return;
            } else {
                ELTrie.matchContRec(pat[1], 0, sub, curr, k);
            }
        }
    }

    private static matchContRec(
        row: Array<PathComponent<VarOrVal>>,
        ix: number,
        sub: Substitution<string>,
        curr: ELTrieNode,
        k: (s: Substitution<string>) => void
    ): void {
        if (ix >= row.length) {
            k(sub);
            return;
        }
        if (curr === null) { return; }

        const type = row[ix].type;
        const kv = row[ix].key instanceof Variable ? sub.lookupAsVar(row[ix].key) : row[ix].key;
        if (kv instanceof Variable) {
            if (curr.type === '!') {
                ELTrie.matchContRec(row, ix+1, sub.bind(kv, curr.key), curr.child, k);
            } else {
                const children = curr.children;
                const keys = Object.keys(children);
                if (type === '!' && keys.length !== 1) {
                    return;
                }
                for (const key of keys) {
                    ELTrie.matchContRec(row, ix+1, sub.bind(kv, key), children[key], k);
                }
            }
        } else {
            if (curr.type === '.') {
                const next = curr.children[kv];
                if (next === undefined || type === '!' && Object.keys(curr.children).length !== 1) {
                    return;
                }
                ELTrie.matchContRec(row, ix+1, sub, next, k);
            } else if (kv === curr.key) { // curr.type === '!'
                ELTrie.matchContRec(row, ix+1, sub, curr.child, k);
            }
        }
    }

    /**
     * Non-destructively creates a version of this [[ELTrie]] with the retractions and insertions
     * applied.
     *
     * Currently, this just brute-force copies.
     *
     * @param retractions Elements to speculatively remove from this.
     * @param insertions Elements to speculatively add to this.
     * @returns A version of this with elements from retractions removed and insertions added.
     */
    overlay(retractions: ReadOnlyELTrie, insertions: ReadOnlyELTrie): ELTrie {
        const result = this.clone();
        result.minus(retractions);
        for (const row of insertions.enumerate()) {
            result.insert(row);
        }
        return result;
    }
}

primitiveObjects.push(ELTrie);

/*
class Overlay {
    constructor(
        private readonly base: ELTrie,
        private readonly retractions: ELTrie,
        private readonly insertions: ELTrie,
    ) {}

    matchCont(pat: Pattern, sub: Substitution<string>, k: (s: Substitution<string>) => void): void {
        // TODO: All this can and should be optimized. This is probably worse than just cloning.
        // Logic should be equivalent to:
        // Lookup in base.
        // If it's not there, lookup in insertions.
        // If it is there, lookup in retractions.
        //     If it's in retractions, lookup in insertions.
        //     If it's not in retractions, then probably the simplest thing to do is make a
        //         singleton trie, merge insertions into it, then lookup in the result.
        this.insertions.matchCont(pat, sub, k);
        this.base.matchCont(pat, sub, s2 => {
            const row = completelyGroundJson(pat, s2);
            if (!this.retractions.includes(row) && !this.insertions.includes(row)) {
                // Need to check if it was implicitly retracted.
                const tmpDb = new ELTrie();
                tmpDb.insert(row);
                tmpDb.merge(this.insertions.clone()); // TODO: We don't need a full merge.
                if (tmpDb.includes(row)) {
                    return k(s2);
                }
            }
        });
    }
}
*/
