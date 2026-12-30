import test from "node:test";import assert from "node:assert/strict";
import {reciprocalDefault,reciprocalOptions,reciprocalTypes} from "../lib/family/reciprocal.ts";
test("parent and child map in both directions",()=>{assert.equal(reciprocalDefault("mother"),"child");assert.equal(reciprocalDefault("father"),"child");assert.equal(reciprocalDefault("daughter"),"parent");assert.equal(reciprocalDefault("son"),"parent");});
test("gender-neutral defaults for siblings and spouses",()=>{assert.equal(reciprocalDefault("brother"),"sibling");assert.equal(reciprocalDefault("wife"),"spouse");assert.ok(reciprocalOptions("sister").includes("brother"));});
test("grandparents and grandchildren are reciprocal",()=>{assert.equal(reciprocalDefault("grandfather"),"grandchild");assert.equal(reciprocalDefault("granddaughter"),"grandparent");});
test("extended family mapping doesn't infer gender",()=>{assert.equal(reciprocalDefault("uncle"),"niece_or_nephew");assert.equal(reciprocalDefault("niece"),"aunt_or_uncle");assert.equal(reciprocalDefault("cousin"),"cousin");});
test("every configured type has reciprocal mapping",()=>{for(const [type,options] of Object.entries(reciprocalTypes)){assert.ok(options.length,type);for(const option of options)assert.ok(reciprocalTypes[option],option);}});
test("unknown type falls back only to other family",()=>assert.deepEqual(reciprocalOptions("unknown"),["other_family"]));
