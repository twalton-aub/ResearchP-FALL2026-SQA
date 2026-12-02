import ts from 'typescript';
import fc from 'fast-check';
import fs from 'node:fs';
import vm from 'node:vm';

const printer = ts.createPrinter();
const options: ts.CompilerOptions = {target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, strict:true, noResolve:true, skipLibCheck:true, types:[]};
function arb(t: string): fc.Arbitrary<any> | undefined {
    t=t.trim();
    if(t==='number') return fc.oneof(fc.integer(),fc.double({noNaN:true,noDefaultInfinity:true}));
    if(t==='string') return fc.string({maxLength:100});
    if(t==='boolean') return fc.boolean();
    if(t==='undefined'||t==='void') return fc.constant(undefined);
    if(t==='null') return fc.constant(null);
    if(t.endsWith('[]')) {const a=arb(t.slice(0,-2)); if(a)return fc.array(a,{maxLength:10});}
    if(t.includes(' | ')){const a=t.split(' | ').map(arb);if(a.every(Boolean))return fc.oneof(...a as fc.Arbitrary<any>[]);}
    if(/^"[^"\\]*"$/.test(t))return fc.constant(JSON.parse(t));
    if(t==='true'||t==='false')return fc.constant(t==='true');
    if(/^-?\d+(\.\d+)?$/.test(t))return fc.constant(Number(t));
    return undefined;
}
function matches(v:any,t:string):boolean {
    if(t.includes(' | '))return t.split(' | ').some(x=>matches(v,x));
    if(t==='void'||t==='undefined')return v===undefined;
    if(t==='null')return v===null;
    if(t.endsWith('[]'))return Array.isArray(v)&&v.every(x=>matches(x,t.slice(0,-2)));
    if(/^"[^"\\]*"$/.test(t))return v===JSON.parse(t);
    if(t==='true'||t==='false')return v===(t==='true');
    if(/^-?\d+(\.\d+)?$/.test(t))return v===Number(t);
    return typeof v===t;
}
function show(v:any):string {if(typeof v==='number'&&!Number.isFinite(v))return String(v);try{return JSON.stringify(v)??String(v);}catch{return String(v);}}
const globals=new Set(['undefined','NaN','Infinity','Math','Number','String','Boolean','Array','Object','JSON','parseInt','parseFloat','isNaN','isFinite','Promise','RegExp','Error','TypeError','RangeError','Set','Map']);
const methods=new Set('abs acos asin atan atan2 ceil floor round trunc min max pow sqrt sign log log2 log10 exp sin cos tan hypot isFinite isNaN isInteger isSafeInteger parseInt parseFloat toString toFixed toPrecision charAt charCodeAt codePointAt at concat includes indexOf lastIndexOf startsWith endsWith slice substring substr split trim trimStart trimEnd toLowerCase toUpperCase replace replaceAll match search repeat padStart padEnd join map filter reduce reduceRight every some find findIndex flat flatMap reverse sort push pop shift unshift splice fill keys values entries has get set add delete clear isArray from of stringify parse resolve reject all allSettled race test exec'.split(' '));
const props=new Set([...methods,'length','size','PI','E','MAX_VALUE','MIN_VALUE','MAX_SAFE_INTEGER','MIN_SAFE_INTEGER','EPSILON','POSITIVE_INFINITY','NEGATIVE_INFINITY','NaN']);
const banned=new Set(['constructor','prototype','__proto__','caller','callee','arguments','eval','Function','require','process','globalThis','global','window','document','fetch','WebSocket','import','module','exports']);
function safe(f:ts.FunctionLikeDeclaration, sf:ts.SourceFile):boolean {
    const names=new Set<string>();
    function collect(n:ts.Node){if((ts.isParameter(n)||ts.isVariableDeclaration(n))&&ts.isIdentifier(n.name))names.add(n.name.text);ts.forEachChild(n,collect);}
    collect(f);
    function visit(n:ts.Node):boolean {
        if(ts.isTypeNode(n))return true;
        if(n.kind===ts.SyntaxKind.ThisKeyword||n.kind===ts.SyntaxKind.SuperKeyword||ts.isWithStatement(n)||ts.isClassExpression(n)||ts.isTaggedTemplateExpression(n))return false;
        if(ts.isIdentifier(n)){
            if(banned.has(n.text))return false;
            const p=n.parent;
            if((ts.isPropertyAccessExpression(p)&&p.name===n)||(ts.isPropertyAssignment(p)&&p.name===n))return true;
            return names.has(n.text)||globals.has(n.text);
        }
        if(ts.isPropertyAccessExpression(n)&&!props.has(n.name.text))return false;
        if(ts.isElementAccessExpression(n)) {const a=n.argumentExpression;if(!ts.isNumericLiteral(a))return false;}
        if(ts.isCallExpression(n)){
            const e=n.expression;
            if(ts.isIdentifier(e)){if(!globals.has(e.text)||!['Number','String','Boolean','parseInt','parseFloat','isNaN','isFinite','Array','Object','RegExp'].includes(e.text))return false;}
            else if(!ts.isPropertyAccessExpression(e)||!methods.has(e.name.text))return false;
        }
        if(ts.isNewExpression(n)&&(!ts.isIdentifier(n.expression)||!['Array','Set','Map','RegExp','Error','TypeError','RangeError'].includes(n.expression.text)))return false;
        return ts.forEachChild(n,c=>!visit(c)?true:undefined)!==true;
    }
    return !!f.body&&visit(f.body)&&f.parameters.every(p=>!p.initializer||visit(p.initializer));
}
function analyze(file:string, checker:ts.TypeChecker, sf:ts.SourceFile){
    const candidates:{name:string,f:ts.FunctionLikeDeclaration}[]=[];
    for(const s of sf.statements){
        if(ts.isFunctionDeclaration(s)&&s.name&&s.body)candidates.push({name:s.name.text,f:s});
        if(ts.isVariableStatement(s))for(const d of s.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.initializer&&(ts.isArrowFunction(d.initializer)||ts.isFunctionExpression(d.initializer)))candidates.push({name:d.name.text,f:d.initializer});
        if(ts.isClassDeclaration(s))for(const m of s.members)if(ts.isMethodDeclaration(m)&&m.body&&ts.isIdentifier(m.name))candidates.push({name:`${s.name?.text??'class'}.${m.name.text}`,f:m});
    }
    const reasons=new Set<string>();
    for(const {name,f} of candidates){
        if(f.asteriskToken||f.parameters.some(p=>!ts.isIdentifier(p.name)||p.dotDotDotToken)){reasons.add('Unsupported parameter or generator');continue;}
        const sig=checker.getSignatureFromDeclaration(f);if(!sig){reasons.add('No signature');continue;}
        let ret=f.type?.getText(sf)??checker.typeToString(checker.getReturnTypeOfSignature(sig));
        const asyncFlag=!!ts.getModifiers(f as ts.HasModifiers)?.some(m=>m.kind===ts.SyntaxKind.AsyncKeyword);
        // Async functions are deferred to a separate worker implementation.
        if(asyncFlag||ret.startsWith('Promise<')){reasons.add('Async function deferred');continue;}
        if(!arb(ret)){reasons.add('Unsupported return type');continue;}
        const args=f.parameters.map(p=>{const a=arb(p.type?.getText(sf)??checker.typeToString(checker.getTypeAtLocation(p)));return a&&(p.questionToken||p.initializer?fc.option(a,{nil:undefined}):a);});
        if(args.some(a=>!a)){reasons.add('Unsupported parameter type');continue;}
        if(!safe(f,sf)){reasons.add('External dependency, instance state or unsupported operation');continue;}
        try{
            const expression=ts.isArrowFunction(f)?f:ts.factory.createFunctionExpression(undefined,undefined,undefined,f.typeParameters,f.parameters,f.type,f.body as ts.Block);
            const code=ts.transpileModule('const target = '+printer.printNode(ts.EmitHint.Expression,expression,sf)+';',{compilerOptions:options}).outputText;
            const rows:any[][]=[];let index=0;
            // Independent generated cases: failures are recorded, and do not stop subsequent cases.
            const values=fc.sample(fc.tuple(...args as fc.Arbitrary<any>[]),{seed:42,numRuns:args.length?10:1});
            for(const input of values){
                let provided='NA',error='NA',category='NA',passed=false;
                try{
                    const ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
                    const literals=input.map(v=>v===undefined?'undefined':JSON.stringify(v)).join(',');
                    const result=vm.runInContext(code+'\ntarget('+literals+')',ctx,{timeout:100});
                    provided=show(result);passed=matches(result,ret);
                    if(!passed){error='Returned value does not match expected type';category='Return type mismatch (review)';}
                }catch(e){error=String(e).split('\n')[0];category='Execution exception or timeout (review)';}
                const testName=`Test_${++index}`;
                const params=f.parameters.length?f.parameters.map((p,i)=>`${p.name.getText(sf)}=${show(input[i])}`):['NA'];
                for(const p of params)rows.push([file,testName,name,passed?'Passed':'Failed',ret,provided,error,category,p]);
            }
            return {rows};
        }catch(e){reasons.add('Harness error: '+String(e).split('\n')[0]);}
    }
    return {skip:[file,'NA',candidates.length?[...reasons].join('; '):'No named function or method']};
}
function batch(files:string[]){
    const program=ts.createProgram(files,options);const checker=program.getTypeChecker();
    for(const file of files){try{const sf=program.getSourceFile(file);const result=sf?analyze(file,checker,sf):{skip:[file,'NA','Source unavailable']};console.log(JSON.stringify(result));}catch(e){console.log(JSON.stringify({skip:[file,'NA',String(e).split('\n')[0]]}));}}
}
if(process.argv[2]==='--batch'){batch(JSON.parse(fs.readFileSync(process.argv[3],'utf8')));}else{const file=process.argv[2];const program=ts.createProgram([file],options);const result=analyze(file,program.getTypeChecker(),program.getSourceFile(file)!);fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2));}
