        // Single source of model truth (Dec 18 model-truth leg):
        // every surface (roster, contracts, Brain rows, Office, API)
        // reads this assignment. Buyer labels stay plain; raw model
        // IDs live only here and in routing values. Brain law:
        // NVIDIA primary -> NVIDIA secondary -> Gemini backup ->
        // own key last. Operator/Assistant primary pinned Super VL.
        const SEAT_MODEL_ASSIGNMENT = {
            Assistant: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
            Operator: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3-ultra-550b-a55b' },
            Finn: { primary: 'poolside/laguna-xs-2.1', secondary: 'nvidia/nemotron-3.5-super-vl-120b-a12b' }, /* Laguna coding; Nemotron is the timeout fallback */
            Maya: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
            Devon: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
            Leo: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3.5-bolt-e4b' },
            Aria: { primary: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondary: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' },
        };
        function plainBrainLabel(model) {
            var m = String(model || '');
            if (!m) return 'Brain not set up';
            if (m.indexOf('gemini') === 0) return 'Gemini backup';
            if (m === 'muse-spark-1.3') return 'Meta own-key brain';
            return 'NVIDIA brain';
        }
        function seatBrainChainText(name) {
            return SEAT_MODEL_ASSIGNMENT[name]
                ? 'Primary NVIDIA brain → backup NVIDIA brain → Gemini backup → own key last'
                : 'Team brain → Gemini backup → own key last';
        }
        window.iDirectorModelAssignment = { assignment: SEAT_MODEL_ASSIGNMENT, plainBrainLabel: plainBrainLabel, seatBrainChainText: seatBrainChainText };
        // State Management
        let appState = {
            defaultModel: 'gemini-3.5-flash-lite',
            apiKey: '',
            tasks: [],
            teammates: [
                { name: 'Assistant', role: "Director's Assistant", model: SEAT_MODEL_ASSIGNMENT.Assistant.primary, avatarSvg: '' },
                { name: 'Operator', role: 'Chief of Staff', model: SEAT_MODEL_ASSIGNMENT.Operator.primary, avatarSvg: '' },
                { name: 'Finn', role: 'Software Engineer', model: SEAT_MODEL_ASSIGNMENT.Finn.primary, avatarSvg: '' },
                { name: 'Maya', role: 'Product Manager', model: SEAT_MODEL_ASSIGNMENT.Maya.primary, avatarSvg: '' },
                { name: 'Devon', role: 'QA Engineer', model: SEAT_MODEL_ASSIGNMENT.Devon.primary, avatarSvg: '' },
                { name: 'Leo', role: 'Designer', model: SEAT_MODEL_ASSIGNMENT.Leo.primary, avatarSvg: '' },
                { name: 'Aria', role: 'Designer', model: SEAT_MODEL_ASSIGNMENT.Aria.primary, avatarSvg: '' },
            ],
            reviews: [],
            recurring: [],
            channels: [
                { id: 'general', name: '# general-ops', desc: 'General team coordination and dispatch announcements', messages: [] },
                { id: 'engineering', name: '# engineering', desc: 'Code architecture, reviews, and pull requests', messages: [] },
                { id: 'security', name: '# security-alerts', desc: 'Security reviews and alerts', messages: [] }
            ],
            currentChannel: 'general',
            activity: []
        };

        // Brain: constants and chat state
        const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
        // ---------- Skills (round 5) ----------
        // A skill is a named capability a role can do. Each skill carries
        // instructions that go into the dispatch prompt when the Operator
        // issues that skill, so the teammate is told HOW to do the work,
        // not just what it is. A teammate's skills come from their role.
        const ROLE_SKILLS = {
            'Software Engineer': [
                { name: 'Build project bundle', desc: 'Build a complete app or game as a project bundle with manifest, per-file byte counts and app-computed hashes. Single-file refused.', instructions: 'Return ONE source-only project bundle: header naming project, language, entry point (and "libraries":["three@0.187.0"] for Three.js/WebXR), then every source file by name. Never write library code, manifest.json, byte counts, hashes, or a digest — the app inserts pinned libraries and computes the manifest. No single file. No markdown code fences. No explanations outside the bundle. Do not truncate the code — finish every function. Make sure the bundle opens and works on its own.' },
                { name: 'Build a 3D game', desc: 'Build a playable 3D game with Three.js as a source bundle.', instructions: 'Build the game with Three.js as a source-only project bundle: header declares "libraries":["three@0.187.0"], index.html loads ./scene.js, scene.js imports * as THREE from \'./lib/three.module.js\'. Never write library code, manifest.json, hashes, or a digest — the app inserts the pinned library and computes the manifest. No CDN, no import map. Renderer with preserveDrawingBuffer: true. Click a piece, then click a square to move. Enforce the real rules of the game. No markdown code fences. No explanations outside the bundle. Do not truncate the code.' },
                { name: 'Fix JavaScript errors', desc: 'Find and fix a bug in a file.', instructions: 'Find the exact error, fix only what is broken, and return the complete corrected source bundle (source files only; never library code, manifest.json, hashes, or a digest). No markdown code fences. Say what the fix was in one short line in your report, not inside the bundle.' },
                { name: 'Write a technical plan', desc: 'Turn a goal into a step-by-step build plan.', instructions: 'Write a short step-by-step plan: what to build first, what each step proves, and what could go wrong. Plain English, no jargon.' },
                { name: 'WebGL Three.js Rift integration', desc: 'Integrate a Rift-quality WebGL/Three.js scene with performance budgets and an honest fallback.', instructions: 'RIFT FLOOR (Billy Dec 18 2026): living 3D scene presence, never a flat stale template. Web3D integration: the 3D canvas is one organ in the page — lazy-init after first paint, pause offscreen (IntersectionObserver + visibilitychange), never block text or CTA, DPR capped (<=2, <=1.5 mobile), pointer tilt subtle (<=6deg) and touch-safe. Three.js performance: use the pinned vendored library declared in the bundle header (no CDN, no library code written by you), instancing/merged geometry for repeats, textures <=1024 (512 mobile), requestAnimationFrame with delta time, transform/opacity only in the DOM layer, 60fps target, dispose geometries/materials on teardown. Asset pipeline: validated glTF/GLB only, lazy load with an honest loading state; no asset claimed that is not in the bundle. WebGL budgets/fallback: if WebGL is unavailable or prefers-reduced-motion is set, ship a static 2D/SVG equivalent with zero information loss. Every button/menu/form does real visible work; no dead href="#", no alert(), no emoji icons.' }
            ],
            'Product Manager': [
                { name: 'Write a product brief', desc: 'Turn an idea into a short product brief.', instructions: 'Write a short brief: the problem, who it is for, what the product does, and how we will know it worked. Plain English, no jargon.' },
                { name: 'List competitors with sources', desc: 'List real competitors with what each one does.', instructions: 'List real competitors by name, one line each saying what it does and where it beats us or loses. Name only products that really exist — say unresolved instead of inventing one.' },
                { name: 'Prioritize a backlog', desc: 'Order a list of work by what matters most.', instructions: 'Order the list by impact first, say why the top three come first, and say plainly what can wait. Plain English, no jargon.' },
                { name: 'Rift acceptance spec', desc: 'Write the Rift-quality acceptance criteria a build must pass, with an owner for every failure.', instructions: 'RIFT FLOOR (Billy Dec 18 2026): write checkable acceptance criteria, each pass/fail with a named owning seat — depth (fg/mg/bg layers move), Pixar character (face/expression/gaze/pose, text never over faces), materials and lighting (warm key, cool fill, rim, soft shadows), cinematic motion and micro-interactions, interaction honesty (every button/menu/form does real visible work, honest states), products advertised by name from the order with no invented facts, mobile 390px and 320px (no horizontal scroll, tap targets >=48px, hero CTA in first viewport), performance budgets, and reduced-motion/WebGL-unavailable fallback with zero information loss. Unknowns stay named, never invented. Flat, stale, static, emoji-icon, or dead-CTA work is a FAIL that blocks the chair until the owning seat fixes it and it passes live.' }
            ],
            'Security Lead': [
                { name: 'Review code for security holes', desc: 'Read code and list its security holes.', instructions: 'Read the code and list every real security hole you find, one line each with where it is and how bad it is. Do not invent holes that are not there — say none found if that is the truth.' },
                { name: 'Write a security checklist', desc: 'Write a checklist for a secure release.', instructions: 'Write a short checklist a release must pass: secrets, access, inputs, and data. Each item must be checkable with a yes or no.' },
                { name: 'Write a threat model', desc: 'List who could attack and how.', instructions: 'List who could attack this product, how they would try, and what stops them. Plain English, no jargon.' }
            ],
            'QA Engineer': [
                { name: 'Test a build and list failures', desc: 'Drive a build and list everything that fails.', instructions: 'Test the build the way a real user would: open it, click through it, try the main flows. List every failure with the exact steps to see it. Say plainly what passed.' },
                { name: 'Write a test checklist', desc: 'Write checks a build must pass.', instructions: 'Write a short checklist of checks with the exact steps for each one and what passing looks like. Each check must be doable in under a minute.' },
                { name: 'Verify a bug fix', desc: 'Check a reported bug is really fixed.', instructions: 'Follow the exact steps that showed the bug, then say fixed or still broken with the evidence. If it is still broken, say what still happens.' },
                { name: 'Rift-quality visual gate', desc: 'Gate a build on the deterministic Rift floor plus the judged visual rubric; FAIL blocks the chair.', instructions: 'RIFT FLOOR (Billy Dec 18 2026), two parts, both must pass. Deterministic floor, counted in code: inline SVG/canvas/WebGL pictures, gradients, box-shadows, @keyframes, transitions, buttons, listeners, IntersectionObserver reveal, working form, CSS 3D transforms, selling menu, prefers-reduced-motion; banned: dead href="#", alert(), emoji icons, invented facts, stale background. Judged rubric: depth layers move, Pixar character face/gaze/pose, materials and three-point lighting, cinematic motion and micro-interactions, interaction honesty, mobile 390px and 320px, performance, honest fallback. First line exactly VISUAL_VERDICT: PASS or VISUAL_VERDICT: FAIL, then exact evidence and fixes; never echo the bundle — an echo is a gate malfunction, named as such. A FAIL blocks the Approval Chair: name the owning seat, exact fix, and rerun live. Claim no render or screenshot you did not run; bench or narration never counts as live proof.' }
            ],
            'Researcher': [
                { name: 'Research a topic with sources', desc: 'Research a topic and report what is true.', instructions: 'Research the topic and report what you found with the source for each claim. Name only sources that really exist — say unresolved instead of inventing one.' },
                { name: 'Summarize findings', desc: 'Turn long findings into a short summary.', instructions: 'Summarize in five short lines or fewer: what matters, what does not, and what is still unknown. Plain English, no jargon.' },
                { name: 'Compare options', desc: 'Compare options side by side.', instructions: 'Compare the options on the same few points: cost, effort, risk, and what you get. End with one clear recommendation and why.' }
            ],
            'Designer': [
                { name: 'Design a UI layout', desc: 'Lay out a screen that is easy to use.', instructions: 'Describe the layout: what goes where, what the user sees first, and what they tap next. Keep it to one screen at a time and say why each choice helps the user.' },
                { name: 'Review a UI for consistency', desc: 'Check a UI for things that do not match.', instructions: 'List every inconsistency you find: colors, sizes, labels, and spacing that do not match the rest. One line each with where it is.' },
                { name: 'Write a design spec', desc: 'Write a spec a builder can follow.', instructions: 'Write a spec with the layout, the colors, the text on each button, and what happens when the user taps it. A builder must be able to follow it without asking you anything.' },
                { name: 'Rift-quality 3D scene design', desc: 'Design a living Rift-quality 3D scene: Pixar look, lighting, cinematic motion, Spline-style interaction.', instructions: 'RIFT FLOOR (Billy Dec 18 2026): living 3D scene presence — depth, lighting, materials, Pixar characters, cinematic motion, micro-animations, working interaction; never a flat stale template, never a blank or stale background. 3D web experience: fg/mg/bg parallax layers, volumetric-feeling subjects, scene tells the product story in the first viewport, pictures of what the business makes are mandatory. Pixar look with Blender character-artist design rules (blockout, squash-and-stretch proportions, big readable silhouette, large expressive eyes, gaze toward headline/CTA, subsurface-feeling skin, glossy eyes, matte cloth; hand-built SVG/Three.js primitives follow the same rules when no validated glTF asset exists — claim no asset you did not ship). Lighting: warm key, cool fill, rim/back separation, soft shadows, filmic grade, text above heads never over faces. Cinematic motion: slow dolly/pan feel, staggered entrances, idle life (breathing bob, blink, steam/sparkle), hover light/pose response, prefers-reduced-motion static equivalent. Spline interaction grammar rebuilt original in CSS 3D/WebGL — drag-orbit subject, hover states per part, scroll-driven scene states — with no Spline account or embed dependency. No emoji icons, no stock-photo claims, no invented facts.' }
            ],
            'Content Writer': [
                { name: 'Draft a post or announcement', desc: 'Write a short post people want to read.', instructions: 'Write it short, in plain English, one idea per paragraph. No hype, no superlatives, no claims you cannot prove.' },
                { name: 'Write documentation', desc: 'Write docs a new user can follow.', instructions: 'Write step-by-step docs a new user can follow without help: what to click, what to type, and what they should see. Say what happens if it goes wrong.' },
                { name: 'Summarize a long text', desc: 'Turn a long text into its essentials.', instructions: 'Summarize in five short lines or fewer: what it says, what matters, and what to do about it. Plain English, no jargon.' }
            ],
            'Data Analyst': [
                { name: 'Analyze numbers and report findings', desc: 'Turn numbers into findings.', instructions: 'Report what the numbers say: what went up, what went down, and by how much. Quote the real numbers. Say plainly when the data does not support a conclusion.' },
                { name: 'Build a simple chart page', desc: 'Show numbers as a chart in a project bundle.', instructions: 'Build a source-only project bundle (index.html entry, plus chart.js if needed) that shows the numbers as a chart with the real values labelled. Never write manifest.json, hashes, or a digest — the app computes the manifest. No markdown code fences. Do not truncate the code.' },
                { name: 'Clean a data list', desc: 'Clean a messy list into a usable one.', instructions: 'Clean the list: remove duplicates, fix obvious errors, and keep the original order. Say how many rows you removed and why.' }
            ],
            'Chief of Staff': [
                { name: 'Rule reviews on evidence', desc: 'Answer every review/Decision immediately with structured feedback. Use when a delivery lands.', instructions: 'Judge order + brief + content + checker evidence. Approve only clean verified work; deny defective work with exact errors. Always Verdict / Works / Improve. Never leave a review sitting.' },
                { name: 'Issue keys and test brains', desc: 'Operator-only key issuance and brain verification. Use when a seat needs a key or a brain fails.', instructions: 'Only the Operator inputs/issues keys. Diagnose by layer: key, model, provider, app, instruction. Verify live before claiming fixed. Never expose a key value.' },
                { name: 'Translate orders into dispatches', desc: 'Turn plain-English Director orders into named-seat plans. Use on every order.', instructions: 'Visible plan, named seats and handoffs, exact target and guardrails. Never silently reduce a build order to one seat when spec/build/QA seats exist.' }
            ],
            "Director's Assistant": [
                { name: 'Verify in the open', desc: 'Check work live in front of the Director. Use before reporting anything done.', instructions: 'Open the real surface, test the real flow, report exact evidence. Bench counts and narration are not proof.' },
                { name: 'Route through the Operator', desc: 'Work Director to Assistant to Operator to team. Use for every build order.', instructions: 'Translate plain orders, work through the Operator, surface only real complete work or a real needed credential.' }
            ]
        };
        var ROLE_SKILL_MERGES = { 'Product Manager': ['Researcher', 'Content Writer', 'Data Analyst'], 'QA Engineer': ['Security Lead'] };
        function skillsForRole(role) { var out = (ROLE_SKILLS[role] || []).slice(); (ROLE_SKILL_MERGES[role] || []).forEach(function (r) { out = out.concat(ROLE_SKILLS[r] || []); }); return out; }
        function skillsForTeammate(mate) {
            var master = skillsForRole(mate ? mate.role : '');
            var saved = (mate && Array.isArray(mate.skills)) ? mate.skills : [];
            var seen = {}, out = [];
            master.forEach(function (sk) { seen[sk.name] = 1; out.push(sk); });
            saved.forEach(function (sk) { var n = (sk && sk.name) || sk; if (n && !seen[n]) { seen[n] = 1; out.push(typeof sk === 'string' ? { name: sk, desc: '', instructions: '' } : sk); } });
            return out;
        }
        function skillByName(role, name) { return skillsForRole(role).find(function (s) { return s.name === name; }) || null; }
        function skillsChips(mate) {
            var sk = skillsForTeammate(mate);
            if (!sk.length) return '';
            return '<div class="flex flex-wrap gap-1 mt-1">' + sk.map(function (s) { return '<span class="text-[10px] bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30" title="' + esc(s.desc || '') + '">' + esc(s.name) + '</span>'; }).join('') + '</div>';
        }
        // ---------- Master seat contracts + skill routing ----------
        // One contract per chain seat: Assistant + Operator manage,
        // 5 builders build (Maya/Aria/Leo/Finn/Devon); other 10 removed Dec 18, skills distributed, no orphan. Focus tags mirror the Python roster;
        // skills stay the role skills above. Everest's external skills
        // are routing references only — never claimed bundled here.
        const SEAT_CONTRACTS = {
            Assistant: { chain: 'management', role: "Director's Assistant", focus: ['plain-English translation', 'unknowns', 'live verification'], verifier: 'Operator', stop: 'Never dispatch builders directly; route through Operator.' },
            Operator: { chain: 'management', role: 'Chief of Staff', focus: ['dispatch routing', 'aggregation', 'evidence rulings'], verifier: 'Assistant', stop: 'Never build solo or approve prose; Director edges stay Director-only.' },
            Finn: { chain: 'builder', role: 'Software Engineer', focus: ['coding', 'build systems', 'bundle generation', 'architecture/integration (Elias)', 'backend/APIs/persistence/deployment prep (Marcus)', 'never audio', 'Rift ownership: WebGL/Three.js integration, performance budgets, asset pipeline, WebGL fallback'], verifier: 'Devon', stop: 'Exact-match patch only on self-build; no rebuild.' },
            Maya: { chain: 'builder', role: 'Product Manager', focus: ['specification', 'acceptance criteria', 'sequencing', 'scope control', 'copy/documentation (Tessa)', 'research/unknowns (Owen)', 'metrics/data honesty (Priya)', 'Rift ownership: Rift acceptance spec, asset/contract integrity, honest loading/fallback, copy unknowns'], verifier: 'Devon', stop: 'No invented requirements; unknowns stay named.' },
            Devon: { chain: 'builder', role: 'QA Engineer', focus: ['test design', 'regression', 'negative proof', 'evidence verification', 'security/secret hygiene/CTA honesty (Zoe)', 'Rift ownership: Rift-quality visual gate, deterministic floor + judged rubric, chair block on FAIL'], verifier: 'Maya', stop: 'Bench or narration never counts as live proof.' },
            Leo: { chain: 'builder', role: 'Designer', focus: ['interaction design', 'responsive layout', 'motion', 'frontend contracts/state (Clara)', 'performance/runtime (Soren)', 'Rift ownership: Spline-style interaction grammar, responsive 390/320, interaction honesty'], verifier: 'Devon', stop: 'Pixar quality every page; text above heads, never faces.' },
            Aria: { chain: 'builder', role: 'Designer', focus: ['cinematic UI', 'avatars', 'visual polish', 'UX flows/accessibility (Ivy)', 'design system/visual QA (Nova)', 'Rift ownership: Rift-quality 3D scene design, Pixar look, lighting, cinematic motion'], verifier: 'Devon', stop: 'Pixar quality every page; text above heads, never faces.' },
        };
        const MASTER_SKILL_ROUTES = {
            'Build project bundle': ['build', 'create', 'implement', 'app', 'bundle', 'self-build', 'self build'],
            'Build a 3D game': ['3d', 'three.js', 'webxr', 'game'],
            'Fix JavaScript errors': ['fix', 'bug', 'error', 'javascript', 'patch'],
            'Write a technical plan': ['technical plan', 'architecture', 'plan the build'],
            'Write a product brief': ['brief', 'spec', 'acceptance', 'product'],
            'List competitors with sources': ['competitor', 'rival', 'market'],
            'Prioritize a backlog': ['backlog', 'prioritize', 'sequence'],
            'Review code for security holes': ['security', 'vulnerability', 'holes', 'secret'],
            'Write a security checklist': ['security checklist', 'secure release'],
            'Write a threat model': ['threat', 'attack'],
            'Test a build and list failures': ['test', 'qa', 'failures', 'verify the build'],
            'Write a test checklist': ['test checklist', 'checks'],
            'Verify a bug fix': ['verify', 'regression', 'bug fix'],
            'Research a topic with sources': ['research', 'source', 'evidence', 'find out'],
            'Summarize findings': ['summarize findings', 'summary of findings'],
            'Compare options': ['compare', 'options', 'versus'],
            'Design a UI layout': ['design', 'layout', 'ui', 'screen', 'pixar'],
            'Review a UI for consistency': ['consistency', 'visual qa', 'review the ui'],
            'Write a design spec': ['design spec', 'visual spec'],
            'Draft a post or announcement': ['post', 'announcement', 'content'],
            'Write documentation': ['documentation', 'docs', 'guide', 'explain'],
            'Summarize a long text': ['summarize', 'summary'],
            'Analyze numbers and report findings': ['analyze', 'data', 'metrics', 'numbers', 'score'],
            'Build a simple chart page': ['chart', 'graph'],
            'Clean a data list': ['clean', 'dataset', 'duplicates'],
            'Rule reviews on evidence': ['review', 'approve', 'reject', 'decision', 'verdict'],
            'Issue keys and test brains': ['key', 'brain', 'provider', 'gemini', 'nvidia'],
            'Translate orders into dispatches': ['dispatch', 'route', 'order', 'assign'],
            'Verify in the open': ['verify', 'live', 'check', 'refresh', 'play'],
            'Route through the Operator': ['operator', 'route', 'order', 'director'],
            'Rift-quality 3D scene design': ['rift', 'pixar', '3d scene', 'scene design', 'cinematic motion', 'lighting', 'blender', 'spline', 'character design', 'parallax'],
            'WebGL Three.js Rift integration': ['rift', 'webgl', 'three.js', 'web3d', 'asset pipeline', 'dpr', 'frame budget', 'gltf'],
            'Rift-quality visual gate': ['rift', 'visual gate', 'visual verdict', 'deterministic floor', 'judged rubric', 'chair block'],
            'Rift acceptance spec': ['rift', 'acceptance spec', 'rift acceptance', 'quality floor', 'acceptance criteria']
        };
        function masterSeatContract(name) {
            var c = SEAT_CONTRACTS[name];
            if (!c) return null;
            var __mate = (typeof appState !== 'undefined' && appState.teammates || []).find(function (m) { return m.name === name; });
            return { name: name, chain: c.chain, role: c.role, focus: c.focus.slice(),
                verifier: c.verifier, stop: c.stop,
                primaryModel: (SEAT_MODEL_ASSIGNMENT[name] && SEAT_MODEL_ASSIGNMENT[name].primary) || (__mate && __mate.model) || null,
                secondaryModel: (SEAT_MODEL_ASSIGNMENT[name] && SEAT_MODEL_ASSIGNMENT[name].secondary) || null,
                skills: (__mate ? skillsForTeammate(__mate) : skillsForRole(c.role)).map(function (s) { return s.name; }) };
        }
        function masterTokens(text) {
            var stop = { the:1, and:1, for:1, with:1, this:1, that:1, from:1, into:1, your:1, you:1, are:1, was:1, were:1, will:1, can:1, all:1, any:1, one:1, two:1 };
            var seen = {}, out = [];
            String(text || '').toLowerCase().split(/[^a-z0-9]+/).forEach(function (t) {
                if (t.length < 3 || stop[t] || seen[t]) return;
                seen[t] = 1; out.push(t);
            });
            return out;
        }
        function seatSkillReward(mate, skillName) {
            // RL reward from in-app evidence only: verified-clean = +1,
            // failed delivery = -1. Laplace prior + bounded UCB exploration.
            // The outside game ledger is never baked into iDIRECTOR.
            var examples = [];
            try { examples = (typeof appState !== 'undefined' && appState.modelData && appState.modelData.examples) || []; } catch (e) {}
            var ok = 0, n = 0;
            examples.forEach(function (e) {
                if (!e || e.skill !== skillName || e.reward === null) return;
                if (e.seat ? e.seat === (mate && mate.name) : e.role === (mate && mate.role)) {
                    n++; if (e.ok) ok++;
                }
            });
            var mean = (ok + 1) / (n + 2);
            var explore = Math.min(0.35, 0.35 * Math.sqrt(Math.log(examples.length + 2) / (n + 1)));
            return { n: n, ok: ok, mean: mean, bonus: (mean - 0.5) * 2 + explore };
        }
        function routeMasterSkillDetail(mate, text, requestedSkill) {
            var skills = skillsForTeammate(mate);
            var t = String(text || '').toLowerCase();
            if (/reply with exactly|reply exactly|say only|exactly this and nothing else/.test(t)) {
                return { skill: '', relevance: 0, rewardBonus: 0, exactReply: true, reason: 'exact-reply', onContract: !!(requestedSkill && skills.some(function (s) { return s.name === requestedSkill; })) };
            }
            var queryTokens = masterTokens(t);
            var contract = mate ? SEAT_CONTRACTS[mate.name] : null;
            function relevanceFor(s) {
                var score = t.indexOf(s.name.toLowerCase()) !== -1 ? 10 : 0;
                (MASTER_SKILL_ROUTES[s.name] || []).forEach(function (kw) {
                    if (t.indexOf(kw) !== -1) score += kw.indexOf(' ') !== -1 ? 3 : 1;
                });
                // RAG retrieval over the seat contract + skill text.
                var doc = masterTokens(s.name + ' ' + (s.desc || '') + ' ' + (s.instructions || '') +
                    ' ' + (contract ? contract.focus.join(' ') : ''));
                var hits = queryTokens.filter(function (tok) { return doc.indexOf(tok) !== -1; }).length;
                return score + Math.min(3, hits * 0.5);
            }
            if (requestedSkill) {
                var named = skills.find(function (s) { return s.name === requestedSkill; });
                if (named) return { skill: named.name, relevance: relevanceFor(named), rewardBonus: 0, exactReply: false, reason: 'requested', onContract: true };
            }
            var candidates = skills.map(function (s) {
                var relevance = relevanceFor(s);
                // Reward is a bounded tie-breaker only: it can never
                // overturn a relevance gap or invent an irrelevant skill.
                var bonus = relevance > 0 ? Math.max(-0.05, Math.min(0.05, seatSkillReward(mate, s.name).bonus * 0.05)) : 0;
                return { skill: s.name, relevance: relevance, rewardBonus: bonus, exactReply: false, reason: 'routed', onContract: !requestedSkill };
            }).filter(function (c) { return c.relevance > 0; });
            if (!candidates.length) return { skill: '', relevance: 0, rewardBonus: 0, exactReply: false, reason: 'none', onContract: !requestedSkill };
            var maxRelevance = Math.max.apply(null, candidates.map(function (c) { return c.relevance; }));
            candidates = candidates.filter(function (c) { return c.relevance >= maxRelevance - 0.001; });
            candidates.sort(function (a, b) { return b.rewardBonus - a.rewardBonus; });
            return candidates[0];
        }
        function routeMasterSkill(mate, text, requestedSkill) {
            return routeMasterSkillDetail(mate, text, requestedSkill).skill;
        }
        window.iDirectorMasterRouting = {
            contracts: SEAT_CONTRACTS,
            contractFor: masterSeatContract,
            routeSkill: routeMasterSkill,
            routeSkillDetail: routeMasterSkillDetail,
            seatSkillReward: seatSkillReward,
            skillsForTeammate: skillsForTeammate
        };
        const BRAIN_LS_KEY = 'idirector-brain-v1';
        const CHAT_LS_KEY = 'idirector-chat-v1';
        const MEMORY_LS_KEY = 'idirector-memory-v1';
        let activeChatTeammate = 'Finn';
        let chatHistories = {};
        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }


        // ---------- Live avatars (round 6) ----------
        // Every teammate gets a face generated live from their name: the same
        // name always draws the same face, different names draw different
        // faces. The SVG carries animation hooks (av-face, av-eyes, av-mouth)
        // that the page CSS animates: blink + idle bob everywhere, a talking
        // mouth when the teammate replies in chat, a working bounce while a
        // dispatch runs.
        function avatarHash(name) { var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return h; }
        function generateAvatarSVG(name) {
            var h = avatarHash(name || 'Teammate');
            var bgs = ['#312e81', '#581c87', '#064e3b', '#78350f', '#134e4a', '#4c0519', '#0c4a6e', '#2e1065'];
            var skins = ['#fde68a', '#fecdd3', '#e9d5ff', '#a7f3d0', '#fde68a', '#bae6fd', '#ddd6fe', '#fcd34d'];
            var hairs = ['#4338ca', '#c084fc', '#34d399', '#f59e0b', '#0f766e', '#fda4af', '#7dd3fc', '#a78bfa'];
            var shirts = ['#4338ca', '#7e22ce', '#059669', '#b45309', '#0d9488', '#be123c', '#0369a1', '#6d28d9'];
            var bg = bgs[h % bgs.length], skin = skins[(h >> 3) % skins.length], hair = hairs[(h >> 5) % hairs.length], shirt = shirts[(h >> 7) % shirts.length];
            var hairStyle = (h >> 9) % 4, eyeStyle = (h >> 11) % 3, mouthStyle = (h >> 13) % 3, glasses = ((h >> 15) % 3 === 0);
            var hairSvg = '';
            if (hairStyle === 0) hairSvg = '<path d="M11 13c0-5 3-8 7-8s7 3 7 8v2H11v-2z" fill="' + hair + '"/>';
            else if (hairStyle === 1) hairSvg = '<path d="M10 20c-1-8 3-12 8-12s9 4 8 12l-2 1c0-5-2-8-6-8s-6 3-6 8l-2-1z" fill="' + hair + '"/>';
            else if (hairStyle === 2) hairSvg = '<circle cx="18" cy="6" r="3.5" fill="' + hair + '"/><path d="M11 13c0-5 3-8 7-8s7 3 7 8v2H11v-2z" fill="' + hair + '"/>';
            else hairSvg = '<path d="M11 14l2-6 2 5 2-6 2 5 2-6 2 6" fill="none" stroke="' + hair + '" stroke-width="2" stroke-linecap="round"/>';
            var eyesSvg = '';
            if (eyeStyle === 0) eyesSvg = '<circle cx="15" cy="14" r="1.1" fill="#1e1b4b"/><circle cx="21" cy="14" r="1.1" fill="#1e1b4b"/>';
            else if (eyeStyle === 1) eyesSvg = '<path d="M13.5 14q1.5-1.5 3 0" stroke="#1e1b4b" stroke-width="1.4" stroke-linecap="round" fill="none"/><path d="M19.5 14q1.5-1.5 3 0" stroke="#1e1b4b" stroke-width="1.4" stroke-linecap="round" fill="none"/>';
            else eyesSvg = '<circle cx="15" cy="14" r="1.1" fill="#1e1b4b"/><circle cx="21" cy="14" r="1.1" fill="#1e1b4b"/>';
            if (glasses) eyesSvg += '<circle cx="15" cy="14" r="2.6" fill="none" stroke="#e2e8f0" stroke-width="1"/><circle cx="21" cy="14" r="2.6" fill="none" stroke="#e2e8f0" stroke-width="1"/><path d="M17.6 14h0.8" stroke="#e2e8f0" stroke-width="1"/>';
            var mouthSvg = '';
            if (mouthStyle === 0) mouthSvg = '<path class="av-mouth" d="M15.5 18.5q2.5 2 5 0" stroke="#1e1b4b" stroke-width="1.5" stroke-linecap="round" fill="none"/>';
            else if (mouthStyle === 1) mouthSvg = '<path class="av-mouth" d="M16 18.5h4" stroke="#1e1b4b" stroke-width="1.5" stroke-linecap="round"/>';
            else mouthSvg = '<ellipse class="av-mouth" cx="18" cy="19" rx="1.6" ry="1.2" fill="#1e1b4b"/>';
            return '<svg viewBox="0 0 36 36" class="w-full h-full"><circle cx="18" cy="18" r="18" fill="' + bg + '"/><g class="av-face">' + hairSvg + '<circle cx="18" cy="15" r="6" fill="' + skin + '"/><g class="av-eyes">' + eyesSvg + '</g>' + mouthSvg + '<path d="M6 32c0-6 6-8 12-8s12 2 12 8" fill="' + shirt + '"/></g></svg>';
        }
        var PIXAR_AVATARS = { Director:'director-pixar-v3', Assistant:'assistant-pixar-v3', Operator:'operator-pixar-v3', Maya:'maya-pixar-v3', Finn:'finn-pixar-v3', Devon:'devon-pixar-v3', Leo:'leo-pixar-v4', Aria:'aria-pixar-v4' };
        /* Canonical portraits win over ANY saved roster override
           (avatarSvg/photo/avatar from an older save or New face):
           the 12 v4 + hero v3 cast always render the shipped asset,
           cache-busted so a returning tab cannot paint the old
           photo-real v3 from cache. Sized + eager so no seat (Leo)
           sits pending behind lazy-load. */
        function avatarFor(mate) { var raw = mate ? String(mate.name || '') : 'Teammate'; var n = Object.keys(PIXAR_AVATARS).filter(function (k) { return k.toLowerCase() === raw.trim().toLowerCase(); })[0] || raw; if (PIXAR_AVATARS[n]) return '<img src="assets/avatar-' + PIXAR_AVATARS[n] + '.jpg?v=20261218-pixar4" alt="' + n + '" width="640" height="640" class="w-full h-full object-cover" loading="eager" decoding="async" />'; return (mate && mate.avatarSvg) || generateAvatarSVG(n); }
        // Chain order everywhere a roster renders: Assistant, then Operator, then builders (Director heads Home trio).
        function chainOrderedTeammates() { var rank = { Assistant: 0, Operator: 1 }; var keep = { Assistant:1, Operator:1, Maya:1, Aria:1, Leo:1, Finn:1, Devon:1 }; return (appState.teammates || []).filter(function (m) { return keep[m.name]; }).map(function (m, i) { return { m: m, i: i }; }).sort(function (a, b) { var ra = (a.m.name in rank) ? rank[a.m.name] : 2, rb = (b.m.name in rank) ? rank[b.m.name] : 2; return (ra - rb) || (a.i - b.i); }).map(function (x) { return x.m; }); }
        var talkingTeammate = null;
        function avatarMoodClass(name) {
            // Talking wins over working: a reply is a momentary event and
            // must be visible, or the mouth never moves while a teammate
            // has a working dispatch (the round-7 live proof caught this).
            if (talkingTeammate === name) return 'av-mood-talking';
            var busy = appState.tasks.some(function (t) { return t.assignee === name && t.status === 'working'; });
            if (busy) return 'av-mood-working';
            return '';
        }
        async function regenerateAvatar(name) {
            var mate = appState.teammates.find(function (m) { return m.name === name; });
            if (!mate) return;
            if (PIXAR_AVATARS[name]) { logActivity(name + ' keeps the canonical Pixar portrait.', 'success'); renderTeamRoster(); return; }
            var brain = resolveBrainFor(name);
            if (!brain.key && !hasAnyBrainKey()) { alert(name + ' has no API key — paste their free key in the Brain tab first, then I can draw a new face.'); return; }
            var prompt = 'Draw a friendly cartoon avatar face for a teammate named ' + name + ' (' + (mate.role || '') + '). Reply with ONE inline SVG only, viewBox 0 0 36 36, a circle background, a face, two eyes inside a group with class "av-eyes", a mouth with class "av-mouth", everything wrapped in a group with class "av-face". No markdown fences, no explanations, only the SVG.';
            var svg = await brainGenerate(prompt, brain);
            var clean = stripCodeFences(svg).trim();
            if (clean.indexOf('<svg') === -1) { alert('The brain did not return an SVG — try again.'); return; }
            mate.avatarSvg = clean.slice(clean.indexOf('<svg'), clean.lastIndexOf('</svg>') + 6);
            logActivity('New avatar drawn for ' + name + ' by the brain.', 'success');
            renderTeamRoster();
        }
        window.generateAvatarSVG = generateAvatarSVG;
        window.avatarFor = avatarFor;
        window.regenerateAvatar = regenerateAvatar;

        // ---------- Real agents (round 7) ----------
        // An agent is a loop, not a label: act, observe the result, fix it,
        // remember it, and hand work to a teammate when it needs one.
        // ---------- Bundle law machinery (v2.29) ----------
        // The OUTPUT LAW as code. A delivery is a project bundle: a manifest
        // header line (<<<BUNDLE {"project":...,"language":...,"entry":...}>>>),
        // then each file under a <<<FILE path>>> line, closed by <<<END BUNDLE>>>.
        // The app parses the envelope, computes every file's byte count and
        // SHA-256 hash itself, and derives one bundle digest (SHA-256 of the
        // per-file lines "path\nbytes\nsha256", files sorted by path, joined
        // with "\n"). A delivery with no envelope is a single file: invalid
        // shape, refused at intake and failed at grading on shape alone.
        var BUNDLE_SHAPE_ERROR = 'Invalid shape: single-file delivery. The OUTPUT LAW requires a project bundle: a manifest header naming the project, its language, and its entry point, then every file by name. A single file is refused at intake and fails grading on shape alone.';
        function utf8ByteArray(str) {
            var out = [], i, c;
            for (i = 0; i < str.length; i++) {
                c = str.charCodeAt(i);
                if (c < 0x80) { out.push(c); }
                else if (c < 0x800) { out.push(0xc0 | (c >> 6)); out.push(0x80 | (c & 0x3f)); }
                else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length && str.charCodeAt(i + 1) >= 0xdc00 && str.charCodeAt(i + 1) <= 0xdfff) {
                    var cp = 0x10000 + ((c - 0xd800) * 0x400) + (str.charCodeAt(i + 1) - 0xdc00); i++;
                    out.push(0xf0 | (cp >> 18)); out.push(0x80 | ((cp >> 12) & 0x3f)); out.push(0x80 | ((cp >> 6) & 0x3f)); out.push(0x80 | (cp & 0x3f));
                }
                else if (c >= 0xd800 && c <= 0xdfff) { out.push(0xef, 0xbf, 0xbd); }
                else { out.push(0xe0 | (c >> 12)); out.push(0x80 | ((c >> 6) & 0x3f)); out.push(0x80 | (c & 0x3f)); }
            }
            return out;
        }
        function sha256HexSync(str) {
            var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
            var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
            function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
            var bytes = utf8ByteArray(str);
            var bitLen = bytes.length * 8;
            bytes.push(0x80);
            while (bytes.length % 64 !== 56) bytes.push(0);
            var hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
            bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff, (lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);
            var w = new Array(64), block, t;
            for (block = 0; block < bytes.length; block += 64) {
                for (t = 0; t < 16; t++) w[t] = (bytes[block + t * 4] << 24) | (bytes[block + t * 4 + 1] << 16) | (bytes[block + t * 4 + 2] << 8) | bytes[block + t * 4 + 3];
                for (t = 16; t < 64; t++) {
                    var s0 = rr(w[t - 15], 7) ^ rr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
                    var s1 = rr(w[t - 2], 17) ^ rr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
                    w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
                }
                var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
                for (t = 0; t < 64; t++) {
                    var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
                    var ch = (e & f) ^ (~e & g);
                    var temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
                    var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
                    var maj = (a & b) ^ (a & c) ^ (b & c);
                    var temp2 = (S0 + maj) | 0;
                    h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
                }
                H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
            }
            var out = '', i2, s;
            for (i2 = 0; i2 < 8; i2++) { s = (H[i2] >>> 0).toString(16); while (s.length < 8) s = '0' + s; out += s; }
            return out;
        }
        // v2.45: deterministic envelope extraction. A seat delivery may
        // carry garbage preamble/postamble around an exact
        // <<<BUNDLE {...}>>> ... <<<END BUNDLE>>> envelope (live
        // black-box iDROP failure: bundle present later in the text was
        // refused as single-file/no-envelope). Strip ONLY text outside
        // the exact envelope; never invent files, never repair a
        // malformed header or a missing entry file.
        function extractBundleEnvelope(content) {
            var text = String(content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '');
            var lines = text.split('\n'), start = -1, end = -1, i;
            /* Reasoning/duplicate deliveries: last COMPLETE envelope
               wins deterministically; text outside it is stripped
               before grading/storage, never counted as files. */
            for (i = 0; i < lines.length; i++) {
                if (/^\s*<<<?BUNDLE\s+\{.*\}\s*>>>\s*$/.test(lines[i])) {
                    var __e = -1;
                    for (var __j = i + 1; __j < lines.length; __j++) {
                        if (/^\s*[<</]{0,4}\s*END BUNDLE>{1,3}\s*$/.test(lines[__j])) { __e = __j; break; }
                        if (/^\s*<<<?BUNDLE\s+\{.*\}\s*>>>\s*$/.test(lines[__j])) break;
                    }
                    if (__e !== -1) { start = i; end = __e; }
                    else if (start === -1) { start = i; end = -1; }
                }
            }
            if (start === -1) return { text: text, preamble: '', postamble: '', stripped: text !== String(content || '') };
            var slice = lines.slice(start, end === -1 ? lines.length : end + 1).join('\n');
            var preamble = lines.slice(0, start).join('\n').trim();
            var postamble = end === -1 ? '' : lines.slice(end + 1).join('\n').trim();
            return { text: slice, preamble: preamble, postamble: postamble, stripped: !!(preamble || postamble) };
        }
        window.extractBundleEnvelope = extractBundleEnvelope;

        /* clean1: universal Python sanitizer + parse gate. Model chunks
           arrive with narration/manifest/fence prefixes (L17/L21/L23/L26
           published bytes failed import). Strip known prefix shapes in
           sanitize/parseBundle; chunkOk rejects prose prefixes so the
           proven seed lands instead; grader requires every .py to pass
           a JS-side Python syntax check (valid top-level starts, no
           fence/manifest lines, balanced brackets/quotes). */
        function __pyValidStart(line) {
            return /^\s*(#|\x22{3}|\x27{3}|import\s|from\s|def\s|class\s|@|if[\s(]|elif[\s(]|else\s*:|for\s|while[\s(]|try\s*:|except\b|finally\s*:|with\s|return\b|raise\b|assert\b|pass\b|break\b|continue\b|yield\b|global\s|nonlocal\s|del\s|async\s|await\s|[A-Za-z_][\w]*\s*[:=]|[A-Za-z_][\w]*\s*\(|[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)+\s*(?:\(|=)|[\])},.:]|\d|["'])/.test(line);
        }
        function __pyProsePrefix(content) {
            var lines = String(content || '').split('\n');
            for (var i = 0; i < lines.length; i++) {
                var t = lines[i].trim();
                if (!t) continue;
                if (/^```/.test(t) || /^<<</.test(t)) return true;
                return !__pyValidStart(lines[i]);
            }
            return true;
        }
        function __pyClean(path, text) {
            var t = String(text || '');
            if (!/\.py$/.test(String(path || ''))) return t;
            var lines = t.split('\n');
            function suffixFrom(start, firstLine) {
                var out = [];
                for (var i = start; i < lines.length; i++) {
                    var line = (i === start && firstLine !== null) ? firstLine : lines[i];
                    if (/^```[a-z]*$/i.test(line.trim()) || /^<<<.*>>>$/.test(line.trim())) continue;
                    out.push(line);
                }
                return out.join('\n').replace(/\s+$/, '') + '\n';
            }
            if (!__pyProsePrefix(t) && __pyParses(t)) return suffixFrom(0, null);
            /* Narration-wrapped chunk: try every plausible code start
               (docstring/import/def/class/assignment at column 0, incl.
               a docstring glued to trailing narration) and keep the
               first suffix that actually parses. */
            for (var k = 0; k < lines.length; k++) {
                var cand = null, at = -1;
                if (/^(?:import\s|from\s|def\s|class\s|#)/.test(lines[k])) { cand = lines[k]; at = k; }
                else if ((at = lines[k].indexOf('\x22\x22\x22')) !== -1) { cand = lines[k].slice(at); }
                else if ((at = lines[k].indexOf("\x27\x27\x27")) !== -1) { cand = lines[k].slice(at); }
                else if (/^[A-Za-z_][\w]*\s*=/.test(lines[k])) { cand = lines[k]; at = k; }
                if (cand === null) continue;
                var cleaned = suffixFrom(k, cand);
                if (cleaned.length > 40 && __pyParses(cleaned)) return cleaned;
            }
            return suffixFrom(0, null);
        }
        function __pyCleanChunk(path, text) {
            if (!/\.py$/.test(String(path || ''))) return null;
            var t = String(text || '');
            var esc = String(path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            var m = t.match(new RegExp('<<<FILE\\s+' + esc + '>>>\\n([\\s\\S]*?)(?=\\n<<<FILE|\\n<<<END BUNDLE>>>)'));
            if (m) t = m[1];
            return __pyClean(path, t);
        }
        function __pyParses(content) {
            var lines = String(content || '').split('\n'), depth = 0, i, j, line, tr;
            var inTriple = null;
            for (i = 0; i < lines.length; i++) {
                line = lines[i]; tr = line.trim();
                if (/^```/.test(tr) || /^<<<.*>>>$/.test(tr)) return false;
                if (inTriple) { if (line.indexOf(inTriple) !== -1) inTriple = null; continue; }
                var tm = tr.match(/^(?:\x22{3}|\x27{3})/);
                if (tm && tr.length > 3 && tr.indexOf(tm[0], 3) === -1) { inTriple = tm[0]; continue; }
                if (tr && !/^\s/.test(line) && depth === 0 && !__pyValidStart(line)) return false;
                var inStr = null;
                for (j = 0; j < line.length; j++) {
                    var c = line[j];
                    if (inStr) { if (c === '\\') j++; else if (c === inStr) inStr = null; continue; }
                    if (c === '#') break;
                    if (c === '"' || c === "'") { inStr = c; continue; }
                    if (c === '(' || c === '[' || c === '{') depth++;
                    if (c === ')' || c === ']' || c === '}') { depth--; if (depth < 0) return false; }
                }
                if (inStr) return false;
            }
            return depth === 0 && !inTriple;
        }
        window.__pyClean = __pyClean; window.__pyCleanChunk = __pyCleanChunk;
        window.__pyProsePrefix = __pyProsePrefix; window.__pyParses = __pyParses;

        /* seat1 (b20261212-seat1, Billy Fouts order: no caveat —
           seat work must land, not be erased by seed fallback).
           Per-file repair/normalize + exact-error retry, and greedy
           seat-preserving gate fallback. See RECEIPT-v249-seat1.md. */
        function __seatTopNames(content) {
            var out = [], lines = String(content || '').split('\n');
            for (var i = 0; i < lines.length; i++) {
                var m = lines[i].match(/^(def|class)\s+([A-Za-z_]\w*)/);
                if (m) out.push({ kind: m[1], name: m[2] });
            }
            return out;
        }
        function __seatAllNames(content) {
            var out = [], re = /^\s*(?:def|class)\s+([A-Za-z_]\w*)/gm, m;
            while ((m = re.exec(String(content || '')))) out.push(m[1]);
            return out;
        }
        function __seatCheckStrings(content) {
            var out = [], re = /check\(\s*["']([^"']+)["']/g, m;
            while ((m = re.exec(String(content || '')))) out.push(m[1]);
            if (/ALL TESTS RAN CLEAN/.test(String(content || ''))) out.push('ALL TESTS RAN CLEAN');
            return out;
        }
        function __seatChunkWhy(path, content, seed) {
            var why = [], c = String(content || ''), sd = String(seed || '');
            if (!c.trim()) why.push(path + ' is empty');
            if (sd && c.trim().length < Math.floor(sd.trim().length * 0.85))
                why.push(path + ' is ' + c.trim().length + ' chars, under 85% of the proven file (' + sd.trim().length + ') — return the COMPLETE file, not a shortened version');
            if (/\.py$/.test(path) && __pyProsePrefix(c))
                why.push(path + ' starts with narration/prose, not Python code — return code only, no explanation, no fences');
            if (/\.py$/.test(path) && !__pyParses(c))
                why.push(path + ' does not parse as Python (unbalanced brackets/quotes or stray prose) — return syntactically complete code');
            if (/<<<BUNDLE|<<<FILE|<<<END BUNDLE>>>/.test(c))
                why.push(path + ' contains bundle markers — return only this one file\'s contents');
            if (/\bTODO\b|not implemented|placeholder|stub implementation|lorem ipsum/i.test(c))
                why.push(path + ' contains TODO/placeholder/stub text — implement it fully');
            if (/subprocess|os\.system|socket\.|urllib|requests\.|http\.client|\beval\s*\(|\bexec\s*\(/i.test(c))
                why.push(path + ' uses a banned pattern (shell/network/eval/exec) — remove it');
            if (/[^\x00-\x7F]/.test(c.slice(-240)))
                why.push(path + ' ends with non-ASCII/truncated tail — finish the file completely');
            if (sd && /\.py$/.test(path)) {
                var have = __seatAllNames(c);
                __seatAllNames(sd).forEach(function (n) {
                    if (have.indexOf(n) === -1) why.push(path + ' is missing required name "' + n + '" — keep every def/class/method name from the proven file exactly');
                });
                __seatCheckStrings(sd).forEach(function (n) {
                    if (c.indexOf(n) === -1) why.push(path + ' is missing required check string "' + n + '" — keep every PASS/check line verbatim');
                });
            }
            return why;
        }
        function __seatRepairChunk(path, text, seed) {
            var t = String(text || ''), sd = String(seed || '');
            var esc = String(path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            var m = t.match(new RegExp('<<<FILE\\s+' + esc + '>>>\\n([\\s\\S]*?)(?=\\n<<<FILE|\\n<<<END BUNDLE>>>|$)'));
            if (m) t = m[1];
            t = t.replace(/^\s*```[a-z]*\n/i, '').replace(/\n```\s*$/, '');
            if (/\.py$/.test(path)) {
                var cc = __pyCleanChunk(path, t);
                if (cc !== null) t = cc;
            } else if (/\.md$/i.test(path)) {
                var h = t.indexOf('\n#');
                if (h > 0 && !/^\s*#/.test(t)) t = t.slice(h + 1);
            }
            t = t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
            t = t.split('\n').map(function (l) { return l.replace(/^\t+/, function (tabs) { return tabs.split('').map(function () { return '    '; }).join(''); }); }).join('\n');
            var lines = t.split('\n');
            if (lines.length && lines[0].trim() === path) lines.shift();
            t = lines.join('\n').trim() + '\n';
            if (/\.py$/.test(path) && sd) {
                /* Semantically equivalent top-level renames land via
                   alias: missing proven name + exactly the extra new
                   names of the same kind -> append `proven = new`. */
                var seedTop = __seatTopNames(sd), haveTop = __seatTopNames(t);
                var haveNames = haveTop.map(function (x) { return x.name; });
                var seedNames = seedTop.map(function (x) { return x.name; });
                var missing = seedTop.filter(function (x) { return haveNames.indexOf(x.name) === -1; });
                var extra = haveTop.filter(function (x) { return seedNames.indexOf(x.name) === -1; });
                ['def', 'class'].forEach(function (kind) {
                    var mk = missing.filter(function (x) { return x.kind === kind; });
                    var ek = extra.filter(function (x) { return x.kind === kind; });
                    if (mk.length && mk.length === ek.length) {
                        /* Normalize the seat's renamed symbol back to
                           the proven name (body stays the seat's), so
                           exact-name chunkOk/gate checks pass on
                           semantically equivalent work. */
                        mk.forEach(function (x, i) {
                            t = t.replace(new RegExp('\\b' + ek[i].name + '\\b', 'g'), x.name);
                        });
                    }
                });
                /* Restore a missing entry call the proven file ends with. */
                var tail = sd.trim().match(/\n([A-Za-z_]\w*)\(\)\s*$/);
                if (tail && new RegExp('def\\s+' + tail[1] + '\\b').test(t) &&
                    !new RegExp(tail[1] + '\\(\\)\\s*$').test(t.trim())) {
                    t = t.replace(/\s+$/, '') + '\n\n\n' + tail[1] + '()\n';
                }
            }
            return t;
        }

        /* directorcode3: large files split into seat-sized parts.
           director_code.py is 14.4k — one chunk truncates. Split at
           top-level boundaries into <=5500-char parts, each part
           repair/retry with exact errors, assemble, full chunkOk. */
        function __seatSplitSeed(seed) {
            var lines = String(seed || '').split('\n'), parts = [], cur = [];
            function flush() { if (cur.length) { parts.push(cur.join('\n')); cur = []; } }
            lines.forEach(function (l) {
                var boundary = /^(def |class |[A-Z_][A-Z0-9_]*\s*=|if __name__)/.test(l);
                if (boundary && cur.join("\n").length > 3000) flush();
                cur.push(l);
                if (cur.join("\n").length > 4500 && /^$/.test(l)) flush();
            });
            flush();
            return parts.filter(function (p) { return p.trim().length; });
        }
        function __seatPartWhy(path, part, seedPart, i, n) {
            var why = [], c = String(part || '');
            if (c.trim().length < Math.floor(String(seedPart).trim().length * 0.85))
                why.push(path + ' part ' + i + '/' + n + ' too short (' + c.trim().length + ' vs proven ' + String(seedPart).trim().length + ') — return this part complete to its last line');
            if (/[^\x00-\x7F]/.test(c.slice(-240)))
                why.push(path + ' part ' + i + '/' + n + ' ends non-ASCII/truncated — finish completely');
            if (/<<<BUNDLE|<<<FILE|<<<END BUNDLE>>>/.test(c))
                why.push(path + ' part ' + i + '/' + n + ' contains bundle markers — code only');
            __seatAllNames(seedPart).forEach(function (nm) {
                if (c.indexOf(nm) === -1) why.push(path + ' part ' + i + '/' + n + ' missing required name "' + nm + '"');
            });
            return why;
        }
        window.__seatSplitSeed = __seatSplitSeed;
        window.__seatPartWhy = __seatPartWhy;
        function __seatCallBrain(baseCall, fix) {
            return async function (prompt, routeOpts) {
                var pm = String(prompt || '').match(/return ONLY complete contents of (\S+),/);
                if (!pm || !fix || typeof fix.chunkOk !== 'function') return baseCall(prompt, routeOpts);
                var path = pm[1];
                var seedAt = String(prompt).lastIndexOf('verbatim \u2014 edit THIS):\n');
                var seed = seedAt === -1 ? '' : String(prompt).slice(seedAt + 'verbatim \u2014 edit THIS):\n'.length);
                if (seed.length > 9000) {
                    var parts = __seatSplitSeed(seed), assembled = [];
                    for (var pi = 0; pi < parts.length; pi++) {
                        var partWhy = [], partText = null;
                        for (var pa = 1; pa <= 4; pa++) {
                            var pp = 'PATCH-ONLY PART ' + (pi + 1) + '/' + parts.length + ' of ' + path + ' — return ONLY this section complete, code only, no narration, no fences, keep every name verbatim.\n' +
                                (pa > 1 ? 'RETRY ' + pa + ' — previous return REJECTED exact reasons:\n- ' + partWhy.join('\n- ') + '\n' : '') +
                                'Section (verbatim — edit THIS):\n' + parts[pi];
                            var raw = await baseCall(pp, routeOpts);
                            partText = String(raw || '').replace(/^\s*```[a-z]*\n/i, '').replace(/\n```\s*$/, '');
                            partWhy = __seatPartWhy(path, partText, parts[pi], pi + 1, parts.length);
                            if (!partWhy.length) break;
                        }
                        assembled.push(String(partText || '').replace(/\n+$/, ''));
                    }
                    var joined = __seatRepairChunk(path, assembled.join('\n'), seed);
                    var jok = false;
                    try { jok = !!fix.chunkOk(path, joined); } catch (e3) { jok = false; }
                    if (jok) return joined;
                    /* fall through to whole-file exact-error retries */
                }
                var last = null, lastWhy = [];
                for (var attempt = 1; attempt <= 4; attempt++) {
                    var p = prompt;
                    if (attempt > 1) {
                        p = prompt + '\n\nRETRY ' + attempt + ' for ' + path + ' — your previous return was REJECTED for these exact reasons:\n- ' +
                            lastWhy.join('\n- ') +
                            '\nReturn ONLY the complete contents of ' + path + ', code only, no narration, no fences, every proven name and check string kept verbatim, complete to the last line.';
                    }
                    var text;
                    try { text = await baseCall(p, routeOpts); }
                    catch (e) { if (attempt === 1 || last === null) throw e; return last; }
                    var repaired = __seatRepairChunk(path, text, seed);
                    last = repaired;
                    var ok = false;
                    try { ok = !!fix.chunkOk(path, repaired); } catch (e2) { ok = false; }
                    if (ok) return repaired;
                    lastWhy = __seatChunkWhy(path, repaired, seed);
                    if (!lastWhy.length) lastWhy = [path + ' failed the exact shape checks for this file — return the proven file complete, editing only CONFIG/title/labels, keeping every name, route, and check string'];
                }
                return last;
            };
        }
        async function __seatGreedyKeep(opts) {
            /* opts: files[], seatFiles[], seatContent{}, seedContent{},
               buildBundle(contentByPath)->text, verifyBundle(text)->{ok,errors}
               Keeps seat files one at a time while the full gate passes. */
            var kept = [], dropped = [], current = {};
            opts.files.forEach(function (f) { current[f] = opts.seedContent[f]; });
            for (var i = 0; i < opts.seatFiles.length; i++) {
                var f = opts.seatFiles[i];
                if (opts.seatContent[f] === undefined) continue;
                if (opts.seatContent[f] === opts.seedContent[f]) { kept.push(f); continue; }
                var trial = Object.assign({}, current); trial[f] = opts.seatContent[f];
                var v = await opts.verifyBundle(opts.buildBundle(trial));
                if (v && v.ok) { current = trial; kept.push(f); }
                else dropped.push({ path: f, errors: (v && v.errors) || ['gate failed'] });
            }
            return { kept: kept, dropped: dropped, content: current,
                     bundle: opts.buildBundle(current) };
        }
        window.__seatChunkWhy = __seatChunkWhy;
        window.__seatRepairChunk = __seatRepairChunk;
        window.__seatCallBrain = __seatCallBrain;
        window.__seatGreedyKeep = __seatGreedyKeep;
        /* /seat1 */
        function parseBundle(content) {
            if (!content) return null;
            var lines = extractBundleEnvelope(content).text.split('\n'), header = null, files = [], current = null, i, line, bm, fm;
            for (i = 0; i < lines.length; i++) {
                line = lines[i];
                bm = line.match(/^\s*<<<?BUNDLE\s+(\{.*\})\s*>{1,3}\s*$/);
                if (bm && !header) { try { header = JSON.parse(bm[1]); } catch (e) { return null; } continue; }
                fm = line.match(/^\s*<<<FILE\s+(.+?)>{1,3}\s*$/);
                if (fm) { var __fp = fm[1].replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/^path\s*=\s*/i, '').replace(/^["']|["']$/g, ''); current = { path: __fp, lines: [] }; files.push(current); continue; }
                if (/^\s*(?:<<<+END FILE\b.*>+|<\/FILE>)\s*$/.test(line)) { current = null; continue; }
                if (/^\s*[<</]{0,4}\s*END BUNDLE>{1,3}\\?\s*$/.test(line)) break;
                if (current) current.lines.push(line);
            }
            if (!header || !files.length) return null;
            if (!header.project || !header.language || !header.entry) return null;
            var __seen = {}; files.forEach(function (fl) { __seen[fl.path] = fl; }); var outFiles = Object.keys(__seen).map(function (k) { var fl = __seen[k]; return { path: fl.path, content: __pyClean(fl.path, fl.lines.join('\n')) }; });
            var entryOk = outFiles.some(function (fl) { return fl.path === String(header.entry).replace(/[\u0000-\u001f\u007f]/g, '').trim(); });
            if (!entryOk) return null;
            return { project: String(header.project), language: String(header.language), entry: String(header.entry).replace(/[\u0000-\u001f\u007f]/g, '').trim(), libraries: header.libraries, required_files: Array.isArray(header.required_files) ? header.required_files.map(String) : null, files: outFiles };
        }
        function bundleRecordFor(content) {
            var b = parseBundle(content);
            if (!b) return null;
            var recs = b.files.map(function (fl) { return { path: fl.path, bytes: utf8ByteArray(fl.content).length, sha256: sha256HexSync(fl.content) }; });
            recs.sort(function (x, y) { return x.path < y.path ? -1 : (x.path > y.path ? 1 : 0); });
            var digestInput = recs.map(function (r) { return r.path + '\n' + r.bytes + '\n' + r.sha256; }).join('\n');
            return { project: b.project, language: b.language, entry: b.entry, files: recs, digest: sha256HexSync(digestInput) };
        }
        window.parseBundle = parseBundle;
        window.bundleRecordFor = bundleRecordFor;
        window.sha256HexSync = sha256HexSync;

        /* Stage0 gate (Dec 19): Open/Download/Publish eligibility is
           RECOMPUTED from the artifact bytes, never trusted from
           flags. A fabricated PASS / verified=true / approved status
           cannot open a bundle whose content does not parse, whose
           recorded bundle file set/hashes do not match
           the content (Open = graded = Download), that carries
           checkErrors/shapeError, or whose visual gate is not a
           PASS bound to this exact content hash. Rejected/denied
           bundles are impossible to open, download, or approve. */
        /* Deterministic README injected by assembly (never seat-written
           when absent) so the complete-project ZIP says how to run.
           Same generator at grading, gate, Open and Download: the
           README bytes are inside the reviewed = packaged digest. */
        function __readmeForBundle(project, entry, filePaths) {
            var run = /\.html?$/i.test(entry)
                ? 'Open ' + entry + ' in a browser, or serve this folder with any static server (for example: npx serve .) and open the address it prints. No build step and no network are needed; app data is saved in your browser on this device.'
                : 'Entry point: ' + entry + '. See the file list below; run instructions for this language are in the delivery notes.';
            return '# ' + project + '\n\nBuilt with iDIRECTOR by Billy Fouts — https://getidirector.com\n' +
                'DIRECT THE TEAM. BUILD THE THING.\n\n## Run it\n\n' + run + '\n\n## Files\n\n' +
                filePaths.slice().sort().map(function (p) { return '- ' + p; }).join('\n') +
                '\n\nmanifest.json lists every file with its byte count and SHA-256; it is the exact reviewed file set.\n';
        }
        window.__readmeForBundle = __readmeForBundle;
        function __secretShapedPath(p) {
            return (/(^|\/)[^/]*\.env(\.[^/]+)?$/i.test(p) && !/\.(example|sample|template)$/i.test(p)) ||
                /(^|\/)(\.envrc|id_rsa|id_ed25519|[^/]+\.(pem|key|p12|pfx))$/i.test(p);
        }
        /* Identity holes closed (Dec 19): visualGate PASS is REQUIRED
           for web bundles (absent no longer passes); secret-bearing
           bundles fail the gate itself so Open and Download refuse
           alike; file set is set-equality between recomputed content
           files and the recorded bundle files (README.md / Android /
           extra project files allowed), with only mechanical extras
           (assembly README, pinned libraries) permitted beyond the
           content, each hash-verified against its deterministic
           source. Recorded digest must recompute from recorded files. */
        function bundleGateOk(rev, opts) {
            try {
                if (!rev || rev.verified !== true) return false;
                /* forApproval: every gate condition except the status
                   precondition itself, so the Director's approve action
                   can be judged before it sets status='approved'. All
                   other callers keep the full gate, status included. */
                if (!(opts && opts.forApproval) && !(rev.status === 'approved' || (rev.status === 'pending' && rev.approvalChair))) return false;
                if (rev.shapeError) return false;
                if (Array.isArray(rev.checkErrors) && rev.checkErrors.length) return false;
                if (!rev.bundle || !String(rev.content || '').trim()) return false;
                var parsed = parseBundle(rev.content);
                if (!parsed || !parsed.files.length) return false;
                var rec = bundleRecordFor(rev.content);
                if (!rec) return false;
                var recorded = {}, recordedList = (rev.bundle.files || []).slice();
                if (!recordedList.length) return false;
                for (var ri = 0; ri < recordedList.length; ri++) {
                    var rf = recordedList[ri];
                    if (!rf || !rf.path || recorded[rf.path]) return false;
                    if (typeof assemblyPathError === 'function' && assemblyPathError(rf.path)) return false;
                    if (__secretShapedPath(rf.path)) return false;
                    recorded[rf.path] = rf;
                }
                var digestInput = recordedList.slice().sort(function (x, y) { return x.path < y.path ? -1 : 1; })
                    .map(function (r) { return r.path + '\n' + r.bytes + '\n' + r.sha256; }).join('\n');
                if (sha256HexSync(digestInput) !== rev.bundle.digest) return false;
                if (!recorded[parsed.entry]) return false;
                var contentPaths = {};
                for (var i = 0; i < rec.files.length; i++) {
                    var cf = rec.files[i];
                    contentPaths[cf.path] = true;
                    if (cf.path === 'manifest.json') return false;
                    if (!recorded[cf.path] || recorded[cf.path].sha256 !== cf.sha256 || recorded[cf.path].bytes !== cf.bytes) return false;
                }
                var pinned = {};
                try { Object.keys(PINNED_LIBRARIES || {}).forEach(function (k) { (PINNED_LIBRARIES[k].assets || []).forEach(function (a) { pinned[a.path] = a; }); }); } catch (e) {}
                var extras = Object.keys(recorded).filter(function (p) { return !contentPaths[p]; });
                for (var ei = 0; ei < extras.length; ei++) {
                    var ep = extras[ei];
                    if (ep === 'README.md') {
                        var expected = __readmeForBundle(parsed.project, parsed.entry, Object.keys(contentPaths).concat(['README.md']));
                        if (recorded[ep].sha256 !== sha256HexSync(expected) || recorded[ep].bytes !== utf8ByteArray(expected).length) return false;
                    } else if (pinned[ep]) {
                        if (recorded[ep].sha256 !== pinned[ep].sha256 || recorded[ep].bytes !== pinned[ep].bytes) return false;
                    } else return false;
                }
                var scan = (typeof window !== 'undefined') ? window.__idirectorContainsSecret : null;
                if (typeof scan !== 'function') return false;
                for (var si = 0; si < parsed.files.length; si++) {
                    if (__secretShapedPath(parsed.files[si].path)) return false;
                    if (scan(parsed.files[si].content || '')) return false;
                }
                if (/\.html?$/i.test(parsed.entry)) {
                    if (!rev.visualGate || rev.visualGate.verdict !== 'PASS') return false;
                    if (rev.visualGate.artifactSha256 !== sha256HexSync(rev.content)) return false;
                    if (rev.visualGate.finalReviewId != null && rev.visualGate.finalReviewId !== rev.id) return false;
                } else if (rev.visualGate && rev.visualGate.verdict !== 'PASS') return false;
                return true;
            } catch (e) { return false; }
        }
        window.bundleGateOk = bundleGateOk;
        window.bundleGateOkForApproval = function (rev) { return bundleGateOk(rev, { forApproval: true }); };
        /* ArtifactVersion director-approval lock (Dec 19 Testing Room):
           preview/chair is not download. ZIP/APK/export bytes unlock
           only when the Director approved this exact root + envelope.
           Any byte change changes digest/content hash and invalidates. */
        function artifactApprovalOk(rev) {
            try {
                if (!rev || !rev.bundle || !rev.bundle.digest) return false;
                var a = rev.directorApproval;
                if (a && a.approvedBy === 'Director' && (a.root === rev.bundle.digest || (rev.artifactRoot && a.root === rev.artifactRoot)) &&
                    a.contentSha256 === sha256HexSync(rev.content || '') &&
                    (!a.visualArtifactSha256 || (rev.visualGate && a.visualArtifactSha256 === rev.visualGate.artifactSha256))) return true;
                /* Legacy migration: only an explicit Director ruling on a
                   gate-clean bundle counts; Operator/chair never does. */
                return rev.status === 'approved' && rev.decidedBy === 'Director' && bundleGateOk(rev);
            } catch (e) { return false; }
        }
        function artifactDownloadOk(rev) {
            return bundleGateOk(rev) && artifactApprovalOk(rev);
        }
        window.artifactApprovalOk = artifactApprovalOk;
        window.artifactDownloadOk = artifactDownloadOk;
        /* ---------- Release identity + state machine (049 slices 1-2,
           test-mode-16) ----------
           One internal manifest (rev.release, schema idirector-release/1)
           freezes the reviewed identity A; one transition guard is the
           only path a release may advance:
             candidate -> checked -> previewed -> director-approved
               -> zip-delivered -> apk-delivered -> device-confirmed
           with denied/superseded absorbing. Message-049 phase labels are
           carried as `phase` on the same record (no second machine):
             candidate=ASSEMBLED, checked=TESTING, previewed=VERIFIED,
             director-approved=APPROVED, zip/apk/device=DELIVERABLE,
             denied=REJECTED, superseded=SUPERSEDED.
             (049 DRAFT/BUILDING/SEALED are pre-mint: no release record
             exists until a final bundle is assembled and minted.)
           Checker/Devon verdicts are consumed as recorded evidence,
           never recomputed by delivery. Delivery proves packaged B == A
           by hash equality or refuses; it never rebuilds A. The release
           record is internal only: it is never written into the
           generated app or the ZIP (buyer-clean law). Local hashes give
           consistency, not authenticity against the device owner. */
        var RELEASE_SCHEMA = 'idirector-release/1';
        var RELEASE_PHASE = { candidate: 'ASSEMBLED', checked: 'TESTING', previewed: 'VERIFIED',
            'director-approved': 'APPROVED', 'zip-delivered': 'DELIVERABLE',
            'apk-delivered': 'DELIVERABLE', 'device-confirmed': 'DELIVERABLE',
            denied: 'REJECTED', superseded: 'SUPERSEDED' };
        var RELEASE_RANK = { candidate: 0, checked: 1, previewed: 2, 'director-approved': 3,
            'zip-delivered': 4, 'apk-delivered': 5, 'device-confirmed': 6 };
        function __relIsTerminal(state) { return state === 'denied' || state === 'superseded'; }
        function __relNow(ev) { return (ev && ev.at) || new Date().toISOString(); }
        function __relHex64(s) { return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s); }
        /* Canonical JSON: sorted keys, no whitespace. Undefined /
           function / symbol / bigint / non-finite numbers are rejected
           (never silently dropped); Date canonicalizes to its ISO
           string; -0 normalizes to 0. */
        function canonicalJson(v) {
            if (v === null) return 'null';
            if (Object.prototype.toString.call(v) === '[object Date]') return JSON.stringify(v.toISOString());
            var t = typeof v;
            if (t === 'string') return JSON.stringify(v);
            if (t === 'boolean') return v ? 'true' : 'false';
            if (t === 'number') {
                if (!isFinite(v)) throw new Error('canonicalJson: non-finite number');
                return JSON.stringify(v === 0 ? 0 : v);
            }
            if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
            if (t === 'object') {
                var keys = Object.keys(v).sort();
                return '{' + keys.map(function (k) {
                    if (v[k] === undefined) throw new Error('canonicalJson: undefined at ' + k);
                    return JSON.stringify(k) + ':' + canonicalJson(v[k]);
                }).join(',') + '}';
            }
            throw new Error('canonicalJson: unsupported type ' + t);
        }
        function canonicalJsonSha256(obj) { return sha256HexSync(canonicalJson(obj)); }
        window.canonicalJsonSha256 = canonicalJsonSha256;
        /* SHA-256 over raw bytes (ZIP container receipt). Same algorithm
           as sha256HexSync, byte input instead of UTF-8 text, so a
           binary container hashes exactly. */
        function __sha256BytesHexSync(input) {
            var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
            var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
            function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
            var bytes = Array.prototype.slice.call(input);
            var bitLen = bytes.length * 8;
            bytes.push(0x80);
            while (bytes.length % 64 !== 56) bytes.push(0);
            var hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
            bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff, (lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);
            var w = new Array(64), block, t;
            for (block = 0; block < bytes.length; block += 64) {
                for (t = 0; t < 16; t++) w[t] = (bytes[block + t * 4] << 24) | (bytes[block + t * 4 + 1] << 16) | (bytes[block + t * 4 + 2] << 8) | bytes[block + t * 4 + 3];
                for (t = 16; t < 64; t++) {
                    var s0 = rr(w[t - 15], 7) ^ rr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
                    var s1 = rr(w[t - 2], 17) ^ rr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
                    w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
                }
                var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
                for (t = 0; t < 64; t++) {
                    var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
                    var ch = (e & f) ^ (~e & g);
                    var temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
                    var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
                    var maj = (a & b) ^ (a & c) ^ (b & c);
                    var temp2 = (S0 + maj) | 0;
                    h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
                }
                H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
            }
            var out = '', i2, s;
            for (i2 = 0; i2 < 8; i2++) { s = (H[i2] >>> 0).toString(16); while (s.length < 8) s = '0' + s; out += s; }
            return out;
        }
        /* Frozen packaged set, derived deterministically from the exact
           envelope bytes with the same mechanical rules assembleDelivery
           uses (discard seat manifest.json / pinned substitutes, insert
           deterministic README + pinned-library records) but WITHOUT
           running the checker/validator: this is the equality oracle,
           never a re-judge. Returns null when the envelope does not
           parse, declares an unknown library, loses its entry, or
           carries a secret-shaped path. */
        function __relFrozenSet(rev) {
            try {
                if (!rev || !String(rev.content || '').trim()) return null;
                var b = parseBundle(rev.content);
                if (!b) return null;
                var declared = [];
                if (b.libraries != null) {
                    if (!Array.isArray(b.libraries)) return null;
                    for (var di = 0; di < b.libraries.length; di++) {
                        var dn = String(b.libraries[di]);
                        if (typeof PINNED_LIBRARIES === 'undefined' || !PINNED_LIBRARIES[dn]) return null;
                        if (declared.indexOf(dn) === -1) declared.push(dn);
                    }
                }
                var discardThree = { 'lib/three.module.js': true, 'lib/three.core.js': true, 'stats.js': true };
                var wantsThree = declared.indexOf('three@0.187.0') !== -1;
                if (!wantsThree) {
                    var refRe = /(?:\.\/)?lib\/three\.(?:module|core)\.js/;
                    wantsThree = b.files.some(function (fl) {
                        return fl.path !== 'manifest.json' && !discardThree[fl.path] && refRe.test(fl.content);
                    });
                }
                var files = b.files.filter(function (fl) {
                    if (fl.path === 'manifest.json') return false;
                    if (wantsThree && discardThree[fl.path]) return false;
                    return true;
                }).map(function (fl) { return { path: fl.path, content: fl.content }; });
                if (!files.some(function (fl) { return fl.path === b.entry; })) return null;
                var seen = {};
                for (var fi = 0; fi < files.length; fi++) {
                    if (seen[files[fi].path] || __secretShapedPath(files[fi].path)) return null;
                    seen[files[fi].path] = true;
                }
                var libraries = wantsThree ? ['three@0.187.0'] : [];
                var recs = files.map(function (fl) {
                    return { path: fl.path, bytes: utf8ByteArray(fl.content).length, sha256: sha256HexSync(fl.content) };
                });
                if (wantsThree) {
                    PINNED_LIBRARIES['three@0.187.0'].assets.forEach(function (a) {
                        recs.push({ path: a.path, bytes: a.bytes, sha256: a.sha256 });
                    });
                }
                if (!seen['README.md']) {
                    var readme = __readmeForBundle(b.project, b.entry,
                        recs.map(function (r) { return r.path; }).concat(['README.md']));
                    files.push({ path: 'README.md', mechanical: true, content: readme });
                    recs.push({ path: 'README.md', bytes: utf8ByteArray(readme).length, sha256: sha256HexSync(readme) });
                }
                recs.sort(function (x, y) { return x.path < y.path ? -1 : (x.path > y.path ? 1 : 0); });
                var digestInput = recs.map(function (r) { return r.path + '\n' + r.bytes + '\n' + r.sha256; }).join('\n');
                var root = sha256HexSync(digestInput);
                var manifest = { project: b.project, language: b.language, entry: b.entry,
                    libraries: libraries, creator: 'Billy Fouts', files: recs, bundleDigest: root,
                    bundleDigestScope: 'page algorithm over the files listed in this manifest; manifest.json itself is bundle metadata and is not one of the listed content files' };
                var manifestText = JSON.stringify(manifest, null, 2) + '\n';
                return { project: b.project, language: b.language, entry: b.entry, libraries: libraries,
                    files: recs, sourceFiles: files, root: root, manifest: manifest,
                    manifestText: manifestText, manifestSha256: sha256HexSync(manifestText),
                    contentSha256: sha256HexSync(rev.content || '') };
            } catch (e) { return null; }
        }
        function __relSameIdentity(rel, frozen) {
            return !!(rel && frozen && rel.root === frozen.root &&
                rel.manifestSha256 === frozen.manifestSha256 &&
                rel.contentSha256 === frozen.contentSha256);
        }
        function __relAppendHistory(rel, from, to, event, by, evidence) {
            var evHash = null;
            try { evHash = canonicalJsonSha256(evidence || {}); } catch (e) { evHash = null; }
            rel.history.push({ from: from, to: to, event: event, at: __relNow(evidence),
                by: by || 'system', evidenceSha256: evHash });
            rel.state = to;
            rel.phase = RELEASE_PHASE[to] || to;
        }
        /* Mint once per final bundle identity. Same identity returns the
           existing record (denied stays denied: absorbing). Changed
           identity supersedes the old record (kept in
           rev.releaseHistory) and mints a successor whose approval and
           receipts do not carry over. Denied is absorbing across byte
           changes too (Quinn P2): reverting A -> B -> A re-mints A as
           denied, never as a fresh candidate. IDs carry lineage
           (task/review/supersedes, Quinn P11) so identical bytes in
           another task or review never collide. */
        function mintRelease(rev, opts) {
            opts = opts || {};
            var frozen = __relFrozenSet(rev);
            if (!frozen) return null;
            var existing = (rev.release && rev.release.schema === RELEASE_SCHEMA) ? rev.release : null;
            if (existing && __relSameIdentity(existing, frozen)) return existing;
            var supersedes = null;
            if (existing) {
                supersedes = existing.releaseId;
                if (!__relIsTerminal(existing.state)) {
                    __relAppendHistory(existing, existing.state, 'superseded', 'supersede', opts.by || 'system',
                        { reason: 'bundle bytes changed; successor minted', at: opts.at });
                }
                rev.releaseHistory = (Array.isArray(rev.releaseHistory) ? rev.releaseHistory : []).concat([existing]);
            }
            var lineage = 'task:' + (rev.taskId != null ? rev.taskId : 'none') +
                '\nreview:' + (rev.id != null ? rev.id : 'none') +
                '\nsupersedes:' + (supersedes || 'genesis');
            var rel = {
                schema: RELEASE_SCHEMA,
                applicationId: 'app-' + sha256HexSync(frozen.project + '\n' + frozen.entry +
                    '\ntask:' + (rev.taskId != null ? rev.taskId : 'review:' + (rev.id != null ? rev.id : 'none'))),
                revisionId: 'rev1-' + sha256HexSync(frozen.root + '\n' + frozen.contentSha256 + '\n' + lineage),
                releaseId: 'rel1-' + sha256HexSync(frozen.root + '\n' + frozen.manifestSha256 + '\n' + lineage),
                reviewId: rev.id != null ? rev.id : null,
                taskId: rev.taskId != null ? rev.taskId : null,
                mintedAt: __relNow(opts),
                state: 'candidate', phase: RELEASE_PHASE.candidate,
                root: frozen.root, manifestSha256: frozen.manifestSha256,
                contentSha256: frozen.contentSha256,
                project: frozen.project, language: frozen.language, entry: frozen.entry,
                libraries: frozen.libraries.slice(),
                files: frozen.files.map(function (f) { return { path: f.path, bytes: f.bytes, sha256: f.sha256 }; }),
                checker: null, visual: null, preview: null, approval: null,
                zip: null, apk: null, device: null,
                history: [], supersedes: supersedes, denial: null
            };
            __relAppendHistory(rel, null, 'candidate', 'mint', opts.by || 'system',
                { root: rel.root, manifestSha256: rel.manifestSha256, at: opts.at });
            rev.release = rel;
            rev.artifactRoot = rel.root;
            /* P2: a previously denied exact identity (releaseHistory
               denial, or a Director denial recorded without a release)
               stays denied when the bytes revert to it. */
            var priorDenial = null;
            (Array.isArray(rev.releaseHistory) ? rev.releaseHistory : []).forEach(function (h) {
                if (!priorDenial && h && h.state === 'denied' && __relSameIdentity(h, frozen))
                    priorDenial = h.denial || { deniedBy: 'Director', deniedAt: null, reason: 'denied' };
            });
            if (!priorDenial && rev.directorDenial && rev.directorDenial.root === frozen.root &&
                    rev.directorDenial.contentSha256 === frozen.contentSha256)
                priorDenial = { deniedBy: rev.directorDenial.deniedBy || 'Director',
                    deniedAt: rev.directorDenial.deniedAt || null, reason: 'denied' };
            if (priorDenial) {
                rel.denial = { root: rel.root, deniedAt: priorDenial.deniedAt || __relNow(opts),
                    deniedBy: priorDenial.deniedBy || 'Director',
                    reason: String(priorDenial.reason || 'denied') +
                        ' (exact denied build reverted to; denial is absorbing)' };
                __relAppendHistory(rel, 'candidate', 'denied', 'deny', rel.denial.deniedBy,
                    { reason: rel.denial.reason, at: opts.at });
                rev.status = 'rejected'; rev.directorApproval = null;
                rev.directorDenial = { root: rel.root, contentSha256: rel.contentSha256,
                    deniedAt: rel.denial.deniedAt, deniedBy: rel.denial.deniedBy };
            }
            return rel;
        }
        window.mintRelease = mintRelease;
        function __relRefuse(rel, reason) {
            return { ok: false, reason: reason, state: rel ? rel.state : null, release: rel || null };
        }
        /* The only path a release may advance. Illegal transitions
           refuse with a plain reason and leave state + history
           unchanged. No event recomputes a checker/Devon verdict. */
        function transitionRelease(rev, event, evidence) {
            evidence = evidence || {};
            var rel = rev && rev.release && rev.release.schema === RELEASE_SCHEMA ? rev.release : null;
            if (!rel) return __relRefuse(null, 'No release record for this build yet — nothing can advance or download.');
            var from = rel.state;
            if (__relIsTerminal(from))
                return __relRefuse(rel, 'This exact build is ' + from + ' and stays locked. A changed build is a new release through the full chain.');
            /* Identity drift supersedes before any advance (deny and
               supersede themselves are always recordable). */
            if (event !== 'deny' && event !== 'supersede') {
                var frozenNow = __relFrozenSet(rev);
                if (!__relSameIdentity(rel, frozenNow)) {
                    __relAppendHistory(rel, from, 'superseded', 'supersede', evidence.by || 'system',
                        { reason: 'frozen identity no longer matches the bundle bytes', at: evidence.at });
                    return __relRefuse(rel, 'The bundle bytes changed after this version was frozen, so it is superseded and locked. Test and approve the new exact version.');
                }
            }
            if (event === 'supersede') {
                __relAppendHistory(rel, from, 'superseded', event, evidence.by || 'system', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'deny') {
                if (RELEASE_RANK[from] >= RELEASE_RANK['zip-delivered'])
                    return __relRefuse(rel, 'This exact version was already delivered as a ZIP, so it cannot be denied after the fact. A changed build supersedes it.');
                var denyBy = evidence.by || evidence.deniedBy || 'Director';
                if (['Director', 'checker', 'devon', 'Operator'].indexOf(denyBy) === -1)
                    return __relRefuse(rel, 'Only the Director, or a recorded checker/visual FAIL, can deny this build.');
                rel.denial = { root: rel.root, deniedAt: __relNow(evidence), deniedBy: denyBy,
                    reason: String(evidence.reason || 'denied') };
                __relAppendHistory(rel, from, 'denied', event, denyBy, evidence);
                rev.status = 'rejected'; rev.directorApproval = null;
                rev.directorDenial = { root: rel.root, contentSha256: rel.contentSha256,
                    deniedAt: rel.denial.deniedAt, deniedBy: denyBy };
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'check-recorded') {
                if (from !== 'candidate')
                    return __relRefuse(rel, 'Checker evidence was already recorded for this exact build (state: ' + from + ').');
                var checkFailed = evidence.verified !== true ||
                    (Number(evidence.checkErrorCount) || 0) > 0 || !!evidence.shapeError;
                rel.checker = { verified: evidence.verified === true,
                    checkErrorCount: Number(evidence.checkErrorCount) || 0,
                    shapeError: evidence.shapeError || null, at: __relNow(evidence) };
                if (checkFailed) {
                    var denied = transitionRelease(rev, 'deny', { by: 'checker', at: evidence.at,
                        reason: evidence.shapeError || (evidence.firstError) || 'checker FAIL recorded for this exact build' });
                    denied.reason = 'This build failed its checks, so it is denied and locked: ' + rel.denial.reason;
                    return denied;
                }
                __relAppendHistory(rel, from, 'checked', event, evidence.by || 'checker', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'preview-recorded') {
                if (from !== 'checked' && from !== 'previewed')
                    return __relRefuse(rel, 'Open the Testing Room first: this build must pass its checks before preview evidence counts (state: ' + from + ').');
                var isHtml = /\.html?$/i.test(rel.entry || '');
                var widths = Array.isArray(evidence.mountedWidths) ? evidence.mountedWidths.map(Number) : [];
                if (evidence.identityOk !== true || (evidence.root && evidence.root !== rel.root))
                    return __relRefuse(rel, 'Preview identity does not match the frozen build, so preview evidence was not recorded.');
                var visual = evidence.visual || null;
                /* P8: a bound visual FAIL denies at either width (or
                   none recorded) BEFORE the both-widths PASS check, so
                   a Director FAIL after one mount is absorbing. Visual
                   widths stored are only the widths actually recorded
                   for that verdict — never the mount widths (P1). */
                if (visual && visual.verdict === 'FAIL' &&
                        visual.artifactSha256 === rel.contentSha256) {
                    rel.visual = { verdict: 'FAIL', artifactSha256: visual.artifactSha256,
                        finalReviewId: visual.finalReviewId != null ? visual.finalReviewId : rev.id,
                        widths: Array.isArray(visual.widths) ? visual.widths.map(Number) : [],
                        at: __relNow(evidence), source: visual.source || 'devon' };
                    var vDenied = transitionRelease(rev, 'deny', { by: rel.visual.source === 'director' ? 'Director' : 'devon',
                        at: evidence.at, reason: 'visual FAIL recorded for this exact build' });
                    vDenied.reason = 'The visual check failed for this exact build, so it is denied and locked.';
                    return vDenied;
                }
                if (isHtml && (widths.indexOf(390) === -1 || widths.indexOf(320) === -1))
                    return __relRefuse(rel, 'Preview this exact build at 390px and at 320px in the Testing Room first, then record what you saw.');
                if (isHtml && (!visual || visual.verdict !== 'PASS' ||
                        visual.artifactSha256 !== rel.contentSha256 ||
                        (visual.finalReviewId != null && visual.finalReviewId !== rev.id)))
                    return __relRefuse(rel, 'A visual PASS bound to this exact build is required before approval. Record it in the Testing Room at 390px + 320px.');
                if (visual) rel.visual = { verdict: visual.verdict, artifactSha256: visual.artifactSha256,
                    finalReviewId: visual.finalReviewId != null ? visual.finalReviewId : rev.id,
                    widths: Array.isArray(visual.widths) ? visual.widths.map(Number) : [],
                    at: visual.at || __relNow(evidence), source: visual.source || 'devon' };
                rel.preview = { identityOk: true, mountedWidths: widths, root: rel.root,
                    at: __relNow(evidence), source: evidence.source || (visual && visual.source) || 'testing-room',
                    basis: evidence.basis || 'testing-room identity + mounts' };
                __relAppendHistory(rel, from, 'previewed', event, evidence.by || rel.preview.source, evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'approve') {
                if (from !== 'previewed')
                    return __relRefuse(rel, 'Open the Testing Room first: approve unlocks only after this exact build was previewed at 390px + 320px with a bound visual PASS (state: ' + from + ').');
                if (evidence.approvedBy !== 'Director')
                    return __relRefuse(rel, 'Only the Director can approve this exact version. Operator/chair approval reaches checked/previewed at most.');
                if (!__relHex64(evidence.zipSha256))
                    return __relRefuse(rel, 'Approval must bind the exact ZIP hash, computed from the frozen files before approval. Nothing was approved.');
                if ((evidence.root && evidence.root !== rel.root) ||
                        (evidence.manifestSha256 && evidence.manifestSha256 !== rel.manifestSha256))
                    return __relRefuse(rel, 'Approval identity does not match the frozen build, so nothing was approved.');
                if (!bundleGateOk(rev, { forApproval: true }))
                    return __relRefuse(rel, 'This exact build has not passed its checks and visual gate, so it cannot be approved for download.');
                rel.approval = { root: rel.root, manifestSha256: rel.manifestSha256,
                    zipSha256: evidence.zipSha256, approvedAt: __relNow(evidence),
                    approvedBy: 'Director',
                    noteSha256: evidence.note ? sha256HexSync(String(evidence.note)) : null };
                __relAppendHistory(rel, from, 'director-approved', event, 'Director', evidence);
                rev.status = 'approved'; rev.decidedBy = 'Director';
                rev.decidedAt = rel.approval.approvedAt;
                rev.directorApproval = { schema: 'idirector-artifact-approval/1',
                    versionId: 'av1-' + rel.root, root: rel.root,
                    contentSha256: rel.contentSha256,
                    visualArtifactSha256: (rel.visual && rel.visual.artifactSha256) || '',
                    manifestSha256: rel.manifestSha256, zipSha256: rel.approval.zipSha256,
                    releaseId: rel.releaseId,
                    approvedAt: rel.approval.approvedAt, approvedBy: 'Director' };
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'zip-downloaded') {
                if (from !== 'director-approved' && from !== 'zip-delivered' &&
                        from !== 'apk-delivered' && from !== 'device-confirmed')
                    return __relRefuse(rel, 'Download ZIP unlocks only for the exact version the Director approved (state: ' + from + ').');
                if (!rel.approval || evidence.zipSha256 !== rel.approval.zipSha256)
                    return __relRefuse(rel, 'The packaged ZIP does not hash-equal the approved ZIP, so nothing was delivered. Delivery never rebuilds the approved version.');
                var priorZip = rel.zip;
                rel.zip = { sha256: evidence.zipSha256, bytes: Number(evidence.bytes) || 0,
                    filename: String(evidence.filename || ''), downloadedAt: __relNow(evidence),
                    downloads: ((priorZip && priorZip.downloads) || 0) + 1,
                    externalRehash: (priorZip && priorZip.externalRehash) || null };
                __relAppendHistory(rel, from, from === 'director-approved' ? 'zip-delivered' : from,
                    event, evidence.by || 'Director', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'zip-rehashed') {
                if (!rel.zip || RELEASE_RANK[from] < RELEASE_RANK['zip-delivered'])
                    return __relRefuse(rel, 'No delivered ZIP receipt exists to re-hash yet.');
                if (evidence.source !== 'external-verify' || evidence.ok !== true ||
                        evidence.zipSha256 !== rel.zip.sha256)
                    return __relRefuse(rel, 'ZIP re-hash proof must come from the external verify step over the downloaded container, never from the download click itself.');
                rel.zip.externalRehash = { at: __relNow(evidence), ok: true, by: evidence.by || 'external-verify' };
                __relAppendHistory(rel, from, from, event, evidence.by || 'external-verify', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'apk-delivered') {
                if (from !== 'zip-delivered')
                    return __relRefuse(rel, 'An APK receipt binds to the delivered approved ZIP first (state: ' + from + ').');
                if (evidence.sourceRoot !== rel.root || !rel.zip ||
                        evidence.sourceZipSha256 !== rel.zip.sha256 ||
                        evidence.auditOk !== true || !__relHex64(evidence.apkSha256) ||
                        !evidence.packageId || !evidence.versionName ||
                        !(Number(evidence.versionCode) > 0) ||
                        ['debug-test', 'release'].indexOf(evidence.signing) === -1)
                    return __relRefuse(rel, 'APK receipt does not bind to this exact approved ZIP (source root, ZIP hash, package, version, signing, asset audit), so it was not recorded.');
                rel.apk = { sourceRoot: evidence.sourceRoot, sourceZipSha256: evidence.sourceZipSha256,
                    packageId: String(evidence.packageId), versionName: String(evidence.versionName),
                    versionCode: Number(evidence.versionCode), apkSha256: evidence.apkSha256,
                    apkBytes: Number(evidence.apkBytes) || 0, signing: evidence.signing,
                    ciRunId: evidence.ciRunId || null, driveFile: evidence.driveFile || null,
                    deliveredAt: __relNow(evidence), interim: true };
                __relAppendHistory(rel, from, 'apk-delivered', event, evidence.by || 'ci', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            if (event === 'device-confirmed') {
                if (from !== 'apk-delivered')
                    return __relRefuse(rel, 'Device confirmation follows a delivered APK receipt (state: ' + from + ').');
                if (evidence.by !== 'Director' || !rel.apk || evidence.apkSha256 !== rel.apk.apkSha256)
                    return __relRefuse(rel, 'Only the Director confirming the exact delivered APK hash on the device counts.');
                rel.device = { confirmedAt: __relNow(evidence), by: 'Director', apkSha256: evidence.apkSha256 };
                __relAppendHistory(rel, from, 'device-confirmed', event, 'Director', evidence);
                return { ok: true, state: rel.state, release: rel };
            }
            return __relRefuse(rel, 'Unknown release event "' + String(event) + '" — nothing changed.');
        }
        window.transitionRelease = transitionRelease;
        /* Mint + advance from recorded evidence only, capped at
           previewed: approval always requires the Director transition
           binding the ZIP hash, so legacy/chair/Operator records and
           forged status flags can never mint their way to download.
           Legacy hash-bound directorApproval is noted, not upgraded;
           the Director re-approves in the Testing Room to bind the ZIP. */
        function ensureRelease(rev) {
            try {
                if (!rev || !rev.bundle) return null;
                var rel = mintRelease(rev);
                if (!rel || __relIsTerminal(rel.state)) return rel;
                /* Migration (P1): a test-mode-15 record advanced to
                   previewed on invented Devon widths is demoted to
                   checked; only real room mounts re-advance it.
                   Approved/delivered records are untouched. */
                if (rel.state === 'previewed' && rel.preview &&
                        rel.preview.basis === 'recorded Devon visual PASS hash-bound + frozen identity recompute') {
                    rel.preview = null; rel.visual = null;
                    __relAppendHistory(rel, 'previewed', 'checked', 'preview-evidence-invalidated',
                        'system', { reason: 'previewed on invented widths (test-mode-15); real Testing Room mounts required' });
                }
                if (rel.state === 'candidate') {
                    var errs = Array.isArray(rev.checkErrors) ? rev.checkErrors : null;
                    if (rev.shapeError || (errs && errs.length) || rev.verified === false) {
                        transitionRelease(rev, 'check-recorded', { verified: false,
                            checkErrorCount: errs ? errs.length : 0, shapeError: rev.shapeError || null,
                            firstError: (errs && errs[0]) || rev.shapeError || null });
                        return rel;
                    }
                    if (rev.verified === true && errs && errs.length === 0) {
                        transitionRelease(rev, 'check-recorded',
                            { verified: true, checkErrorCount: 0, shapeError: null, by: 'checker' });
                    } else return rel;
                }
                if (rel.state === 'checked') {
                    var vg = rev.visualGate;
                    var isHtml = /\.html?$/i.test(rel.entry || '');
                    var vgBound = !!(vg && vg.artifactSha256 === rel.contentSha256 &&
                        (vg.finalReviewId == null || vg.finalReviewId === rev.id));
                    var vgWidths = (vgBound && Array.isArray(vg.widths)) ? vg.widths.map(Number) : [];
                    if (vgBound && vg.verdict === 'FAIL') {
                        /* Bound visual FAIL denies at either width (P8),
                           with only its real recorded widths. */
                        transitionRelease(rev, 'preview-recorded', { identityOk: true, root: rel.root,
                            mountedWidths: vgWidths,
                            source: vg.recordedBy === 'Director' ? 'director' : 'devon',
                            basis: 'recorded visual FAIL bound to this exact build',
                            visual: { verdict: 'FAIL', artifactSha256: vg.artifactSha256,
                                finalReviewId: vg.finalReviewId, widths: vgWidths, at: vg.at || null,
                                source: vg.recordedBy === 'Director' ? 'director' : 'devon' } });
                    } else if (vgBound && vg.verdict === 'PASS' && vg.recordedBy === 'Director' &&
                            vgWidths.indexOf(390) !== -1 && vgWidths.indexOf(320) !== -1) {
                        /* Only a Director Testing Room PASS recorded after
                           real 390+320 mounts advances to previewed (P1).
                           A Devon PASS (production records carry no widths)
                           is checked evidence only: it never invents
                           mounts, and the Director still previews the
                           exact build in the room before approval. */
                        transitionRelease(rev, 'preview-recorded', { identityOk: true, root: rel.root,
                            mountedWidths: vgWidths,
                            source: 'director',
                            basis: 'Testing Room identity + 390/320 mounts (recorded)',
                            visual: { verdict: 'PASS', artifactSha256: vg.artifactSha256,
                                finalReviewId: vg.finalReviewId, widths: vgWidths, at: vg.at || null,
                                source: 'director' } });
                    } else if (!isHtml && !vgBound) {
                        transitionRelease(rev, 'preview-recorded', { identityOk: true, root: rel.root,
                            mountedWidths: [], source: 'identity',
                            basis: 'non-html entry: frozen identity recompute (no visual gate in existing law)' });
                    }
                }
                return rel;
            } catch (e) { return (rev && rev.release) || null; }
        }
        window.ensureRelease = ensureRelease;
        /* One gate for every surface. preview/open: previewed or beyond
           with the existing gate conditions (status precondition aside,
           so chair-pending previewed builds open in the room).
           download: director-approved or beyond, approval bound to
           root+manifest+ZIP, existing bundle gate + artifact approval.
           apk: zip-delivered or beyond with a ZIP receipt (the in-
           product APK button stays disabled until dispatch is proven).
           denied/superseded: metadata only. */
        function releaseGateOk(rev, purpose) {
            try {
                if (!rev) return false;
                if (purpose === 'metadata') return true;
                var rel = ensureRelease(rev);
                if (!rel || __relIsTerminal(rel.state)) return false;
                var rank = RELEASE_RANK[rel.state];
                if (rank === undefined) return false;
                var frozen = __relFrozenSet(rev);
                if (!__relSameIdentity(rel, frozen)) return false;
                if (purpose === 'preview' || purpose === 'open')
                    return rank >= RELEASE_RANK.previewed && bundleGateOk(rev, { forApproval: true });
                if (purpose === 'download')
                    return rank >= RELEASE_RANK['director-approved'] &&
                        !!(rel.approval && rel.approval.approvedBy === 'Director' &&
                            rel.approval.root === rel.root &&
                            rel.approval.manifestSha256 === rel.manifestSha256 &&
                            __relHex64(rel.approval.zipSha256)) &&
                        bundleGateOk(rev) && artifactApprovalOk(rev);
                if (purpose === 'apk')
                    return rank >= RELEASE_RANK['zip-delivered'] && !!(rel.zip && rel.zip.sha256);
                return false;
            } catch (e) { return false; }
        }
        window.releaseGateOk = releaseGateOk;
        /* Equality-oracle assembly for approval/download: exact frozen
           files + manifest, pinned assets fetched and hash-verified
           when declared. Runs no checker and no Devon verdict. */
        async function __assembleFrozenOracle(rev) {
            var frozen = __relFrozenSet(rev);
            if (!frozen) return { ok: false, errors: ['bundle envelope does not parse as a complete app bundle'] };
            var files = frozen.sourceFiles.slice();
            if (frozen.libraries.indexOf('three@0.187.0') !== -1) {
                try {
                    var assets = PINNED_LIBRARIES['three@0.187.0'].assets;
                    for (var ai = 0; ai < assets.length; ai++) files.push(await fetchPinnedAsset(assets[ai]));
                } catch (e) {
                    return { ok: false, errors: ['pinned library could not be verified: ' + (e && e.message ? e.message : e)] };
                }
            }
            return { ok: true, errors: [], project: frozen.project, language: frozen.language,
                entry: frozen.entry, libraries: frozen.libraries, files: files,
                manifest: frozen.manifest, manifestText: frozen.manifestText,
                record: { project: frozen.project, language: frozen.language, entry: frozen.entry,
                    libraries: frozen.libraries, files: frozen.files, digest: frozen.root,
                    assembled: true }, frozen: frozen };
        }
        window.__assembleFrozenOracle = __assembleFrozenOracle;
        function __relOracleMatches(asm, rel) {
            try {
                if (!asm || !asm.ok || !rel) return false;
                if (asm.record.digest !== rel.root) return false;
                if (sha256HexSync(asm.manifestText) !== rel.manifestSha256) return false;
                var asmFiles = (asm.record.files || []).slice().sort(function (x, y) { return x.path < y.path ? -1 : 1; });
                if (asmFiles.length !== rel.files.length) return false;
                for (var i = 0; i < asmFiles.length; i++) {
                    if (asmFiles[i].path !== rel.files[i].path ||
                        asmFiles[i].bytes !== rel.files[i].bytes ||
                        asmFiles[i].sha256 !== rel.files[i].sha256) return false;
                }
                return true;
            } catch (e) { return false; }
        }
        /* Plain-language reason a bundle cannot be opened/downloaded
           yet — shown beside disabled controls, never internal stamps. */
        function bundleGateReason(rev) {
            try {
                if (!rev) return 'Nothing to open yet.';
                if (releaseGateOk(rev, 'download')) return 'Open and Download ZIP are unlocked: you approved this exact build and it passed its checks and the visual gate.';
                if (rev.release && rev.release.state === 'previewed') return 'Test this exact build in the Testing Room at 390px + 320px, then approve that exact version there. Download ZIP and APK unlock only for the version you approved.';
                if (rev.release && rev.release.state === 'checked') return 'Checks passed for this exact build. Open the Testing Room, preview it at 390px and 320px, then approve that exact version there. Download ZIP and APK stay locked until then.';
                if (rev.release && (rev.release.state === 'denied' || rev.release.state === 'superseded')) return 'Open and Download ZIP stay locked: this exact version is ' + rev.release.state + '. A changed build goes through checks, Testing Room preview, and your approval again.';
                if (bundleGateOk(rev)) return 'Test this exact build in the Testing Room, then approve it there. Download ZIP and APK unlock only for the exact version you approved.';
                if (!rev.bundle && rev.deliveryKind !== 'bundle' && !rev.requireBundle) return '';
                if (rev.status === 'rejected') {
                    var why = (Array.isArray(rev.checkErrors) && rev.checkErrors[0]) || rev.shapeError || 'it did not pass its checks';
                    return 'Open and Download ZIP stay locked: this build was denied — ' + String(why).slice(0, 220);
                }
                if (rev.shapeError) return 'Open and Download ZIP stay locked: ' + String(rev.shapeError).slice(0, 220);
                if (Array.isArray(rev.checkErrors) && rev.checkErrors.length)
                    return 'Open and Download ZIP unlock when this build passes its checks. First problem: ' + String(rev.checkErrors[0]).slice(0, 220);
                if (rev.verified !== true) return 'Open and Download ZIP unlock when this build passes its checks and is approved.';
                if (!rev.visualGate || rev.visualGate.verdict !== 'PASS')
                    return 'Open and Download ZIP unlock when the visual check at phone widths passes for this exact build.';
                if (!(rev.status === 'approved' || (rev.status === 'pending' && rev.approvalChair)))
                    return 'Open and Download ZIP unlock when this build is approved.';
                if (bundleGateOk(rev) && !artifactApprovalOk(rev))
                    return 'Test this exact build in the Testing Room, then approve it there. Download ZIP and APK unlock only for the exact version you approved.';
                return 'Open and Download ZIP are locked for this build — its files no longer match the reviewed bundle, or it contains something secret-shaped. Ask the team to redeliver a passing build.';
            } catch (e) { return 'Open and Download ZIP are locked for this build.'; }
        }
        window.bundleGateReason = bundleGateReason;
        /* Assembled (Open/ZIP) bytes must equal the graded record:
           exact digest match, or — for records graded before the
           mechanical README existed — every recorded file hash-equal
           in the assembly and the only additions are that README /
           pinned libraries. Anything else refuses. */
        function assembledMatchesRecord(asm, rev) {
            try {
                if (!asm || !asm.ok || !asm.record || !rev || !rev.bundle) return false;
                if (asm.record.digest === rev.bundle.digest) return true;
                var asmByPath = {};
                (asm.record.files || []).forEach(function (f) { asmByPath[f.path] = f; });
                var recordedPaths = {};
                var recFiles = rev.bundle.files || [];
                for (var i = 0; i < recFiles.length; i++) {
                    recordedPaths[recFiles[i].path] = true;
                    var af = asmByPath[recFiles[i].path];
                    if (!af || af.sha256 !== recFiles[i].sha256 || af.bytes !== recFiles[i].bytes) return false;
                }
                var pinned = {};
                try { Object.keys(PINNED_LIBRARIES || {}).forEach(function (k) { (PINNED_LIBRARIES[k].assets || []).forEach(function (a) { pinned[a.path] = a.sha256; }); }); } catch (e) {}
                return (asm.record.files || []).every(function (f) {
                    return recordedPaths[f.path] || f.path === 'README.md' || pinned[f.path] === f.sha256;
                });
            } catch (e) { return false; }
        }
        window.assembledMatchesRecord = assembledMatchesRecord;
        // ---------- Assembly (v2.42 — Assembly) ----------
        // The missing builder's-hands mechanism from the iDROP Layer 1
        // drive: a seat writes SOURCE ONLY. When a delivery asks for a
        // pinned library (declared in the bundle header, or detected from
        // an import/reference to ./lib/three.module.js), the app fetches
        // the same-origin pinned assets, verifies exact byte count and
        // SHA-256, discards any seat-supplied library/manifest, inserts
        // the real files mechanically, and computes the manifest and
        // bundle digest itself. No seat ever writes library code, a
        // manifest, hashes, or a digest. The library text is never stored
        // in the review or localStorage; Open/Download re-assemble on
        // demand and re-verify. A standalone copy of this page without
        // its sibling assets fails loudly here — by design.
        var PINNED_LIBRARIES = {
            'three@0.187.0': {
                name: 'three@0.187.0',
                assets: [
                    { path: 'lib/three.module.js', url: 'lib/three.module.js', bytes: 658900, sha256: '104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341' },
                    { path: 'lib/three.core.js', url: 'lib/three.core.js', bytes: 1474799, sha256: '613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578' },
                    { path: 'stats.js', url: 'stats.js', bytes: 3295, sha256: '582d0e6d82ce9a9413494f9806888149e23fb5b025def435198998028a700121' }
                ]
            }
        };
        var ASSEMBLY_SOURCE_RULE = 'SOURCE-ONLY RULE: write only your own source files. Never write library code, never include lib/ files, manifest.json, byte counts, hashes, or a bundle digest — the app inserts pinned libraries mechanically and computes the manifest itself. For Three.js/WebXR, declare "libraries":["three@0.187.0"] in the bundle header, make index.html load ./scene.js, and in scene.js use: import * as THREE from \'./lib/three.module.js\'; No CDN and no import map. Create the WebGL renderer with preserveDrawingBuffer: true so the sandbox run can measure the drawn canvas.';
        window.ASSEMBLY_SOURCE_RULE = ASSEMBLY_SOURCE_RULE;
        window.PINNED_LIBRARIES = PINNED_LIBRARIES;
        function assemblyPathError(path) {
            var p = String(path == null ? '' : path);
            if (!p) return 'empty file path';
            if (/[\u0000-\u001f\u007f]/.test(p)) return 'control character in file path "' + p + '" codes [' + p.split('').map(function (ch) { return ch.charCodeAt(0); }).join(',') + ']';
            if (p.indexOf('\\') !== -1) return 'backslash in file path "' + p + '" (paths use forward slashes; backslash traversal is refused)';
            if (p.charAt(0) === '/' || /^[a-zA-Z]:/.test(p)) return 'absolute file path "' + p + '"';
            for (var i = 0; i < p.length; i++) {
                var c = p.charCodeAt(i);
                if (c >= 0xd800 && c <= 0xdbff) { var n = p.charCodeAt(i + 1); if (!(n >= 0xdc00 && n <= 0xdfff)) return 'unpaired surrogate in file path'; i++; }
                else if (c >= 0xdc00 && c <= 0xdfff) return 'unpaired surrogate in file path';
            }
            var segs = p.split('/');
            for (var s = 0; s < segs.length; s++) {
                if (segs[s] === '' || segs[s] === '.') return 'bad segment in file path "' + p + '"';
                if (segs[s] === '..') return 'path traversal in file path "' + p + '"';
            }
            return null;
        }
        function sha256HexOfBytes(bytes, textForFallback) {
            if (window.crypto && crypto.subtle && crypto.subtle.digest) {
                return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
                    var arr = new Uint8Array(buf), out = '';
                    for (var i = 0; i < arr.length; i++) { var h = arr[i].toString(16); out += (h.length < 2 ? '0' : '') + h; }
                    return out;
                });
            }
            return Promise.resolve(sha256HexSync(textForFallback != null ? textForFallback : new TextDecoder().decode(bytes)));
        }
        function fetchPinnedAsset(asset) {
            return fetch(asset.url, { cache: 'no-store' }).then(function (res) {
                if (!res.ok) throw new Error('pinned asset ' + asset.url + ' could not be fetched (HTTP ' + res.status + '). The deployed package must carry it beside the page; no seat-supplied substitute is accepted.');
                return res.arrayBuffer();
            }).then(function (buf) {
                var bytes = new Uint8Array(buf);
                if (bytes.length !== asset.bytes) throw new Error('pinned asset ' + asset.path + ' byte count mismatch: expected ' + asset.bytes + ', got ' + bytes.length + '. Refusing to assemble with an unverified library.');
                return sha256HexOfBytes(bytes).then(function (hex) {
                    if (hex !== asset.sha256) throw new Error('pinned asset ' + asset.path + ' SHA-256 mismatch: expected ' + asset.sha256 + ', got ' + hex + '. Refusing to assemble with an unverified library.');
                    var rec = { path: asset.path, bytes: bytes, mechanical: true };
                    try { rec.content = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { /* binary pinned asset: FileBytes only, no fatal text decode */ }
                    return rec;
                });
            }).catch(function (e) {
                if (e && /pinned asset/.test(e.message || '')) throw e;
                throw new Error('pinned asset ' + asset.url + ' could not be fetched (' + (e && e.message ? e.message : e) + '). The deployed package must carry it beside the page; no seat-supplied substitute is accepted.');
            });
        }
        // assembleDelivery(content): parse the seat's source bundle, insert
        // pinned libraries mechanically, compute manifest + digest.
        // Resolves { ok, errors, shapeError, assetError, libraries, files,
        // manifest, manifestText, record } — files carry content (in memory
        // only); record is the storable metadata (no library text).
        async function assembleDelivery(content, orderText) {
            var b = parseBundle(content);
            if (!b) return { ok: false, errors: [BUNDLE_SHAPE_ERROR], shapeError: BUNDLE_SHAPE_ERROR, record: null };
            var shapeValidation = validateBundleDelivery(content, orderText);
            if (shapeValidation.kind !== 'web' && !shapeValidation.ok) return { ok: false, errors: shapeValidation.errors, shapeError: shapeValidation.errors[0], validation: shapeValidation, record: null };
            var errors = [];
            var declared = [];
            if (b.libraries != null) {
                if (!Array.isArray(b.libraries)) errors.push('Assembly failed: bundle header "libraries" must be an array of pinned library names, e.g. ["three@0.187.0"].');
                else b.libraries.forEach(function (name) {
                    var n = String(name);
                    if (!PINNED_LIBRARIES[n]) errors.push('Assembly failed: unknown library "' + n + '". Pinned libraries the app can insert: ' + Object.keys(PINNED_LIBRARIES).join(', ') + '.');
                    else if (declared.indexOf(n) === -1) declared.push(n);
                });
            }
            var seen = {};
            b.files.forEach(function (fl) {
                var perr = assemblyPathError(fl.path);
                if (perr) errors.push('Assembly failed: ' + perr + '.');
                if (seen[fl.path]) errors.push('Assembly failed: duplicate file path "' + fl.path + '".');
                seen[fl.path] = true;
            });
            var entryErr = assemblyPathError(b.entry);
            if (entryErr) errors.push('Assembly failed: entry ' + entryErr + '.');
            if (errors.length) return { ok: false, errors: errors, record: null };
            var discardAlways = { 'manifest.json': true };
            var discardThree = { 'lib/three.module.js': true, 'lib/three.core.js': true, 'stats.js': true };
            var wantsThree = declared.indexOf('three@0.187.0') !== -1;
            if (!wantsThree) {
                var refRe = /(?:\.\/)?lib\/three\.(?:module|core)\.js/;
                wantsThree = b.files.some(function (fl) { return !discardAlways[fl.path] && !discardThree[fl.path] && refRe.test(fl.content); });
            }
            var libraries = wantsThree ? ['three@0.187.0'] : [];
            var files = b.files.filter(function (fl) {
                if (discardAlways[fl.path]) return false;
                if (wantsThree && discardThree[fl.path]) return false;
                return true;
            }).map(function (fl) { return fl.bytes instanceof Uint8Array ? { path: fl.path, bytes: fl.bytes, content: fl.content } : { path: fl.path, content: fl.content }; });
            if (!files.some(function (fl) { return fl.path === b.entry; })) {
                return { ok: false, errors: ['Assembly failed: entry "' + b.entry + '" is not among the source files after mechanical replacement (a seat-supplied manifest.json or pinned-library file cannot be the entry).'], record: null };
            }
            if (wantsThree) {
                try {
                    var assets = PINNED_LIBRARIES['three@0.187.0'].assets;
                    for (var ai = 0; ai < assets.length; ai++) files.push(await fetchPinnedAsset(assets[ai]));
                } catch (e) {
                    return { ok: false, errors: ['Assembly failed: ' + (e && e.message ? e.message : e)], assetError: true, record: null };
                }
            }
            if (!files.some(function (fl) { return fl.path === 'README.md'; })) {
                files.push({ path: 'README.md', mechanical: true, content: __readmeForBundle(b.project, b.entry, files.map(function (fl) { return fl.path; }).concat(['README.md'])) });
            }
            var encoder = new TextEncoder();
            var recs = [];
            for (var fi = 0; fi < files.length; fi++) {
                var fbytes = files[fi].bytes instanceof Uint8Array ? files[fi].bytes : encoder.encode(files[fi].content);
                recs.push({ path: files[fi].path, bytes: fbytes.length, sha256: await sha256HexOfBytes(fbytes, files[fi].content) });
            }
            recs.sort(function (x, y) { return x.path < y.path ? -1 : (x.path > y.path ? 1 : 0); });
            var digestInput = recs.map(function (r) { return r.path + '\n' + r.bytes + '\n' + r.sha256; }).join('\n');
            var digest = await sha256HexOfBytes(encoder.encode(digestInput), digestInput);
            var manifest = {
                project: b.project, language: b.language, entry: b.entry, libraries: libraries, creator: 'Billy Fouts',
                files: recs, bundleDigest: digest,
                bundleDigestScope: 'page algorithm over the files listed in this manifest; manifest.json itself is bundle metadata and is not one of the listed content files'
            };
            var record = {
                project: b.project, language: b.language, entry: b.entry, libraries: libraries,
                files: recs, digest: digest, assembled: true,
                assembly: 'mechanical — pinned libraries inserted and manifest computed by the app, not written by the seat'
            };
            return {
                ok: true, errors: [], project: b.project, language: b.language, entry: b.entry,
                libraries: libraries, required_files: b.required_files || null, files: files, manifest: manifest,
                manifestText: JSON.stringify(manifest, null, 2) + '\n', record: record
            };
        }
        window.assembleDelivery = assembleDelivery;
        // Static checks over the ASSEMBLED bundle (entry after insertion).
        function staticCheckAssembled(asm) {
            var errors = [];
            var entryFile = null;
            asm.files.forEach(function (fl) { if (fl.path === asm.entry) entryFile = fl; });
            if (!entryFile) return { ok: false, errors: ['Assembly failed: entry "' + asm.entry + '" missing from assembled bundle.'] };
            var entryContent = entryFile.content;
            var machineryValidation = validateBundleDelivery('<<<BUNDLE ' + JSON.stringify({project: asm.project, language: asm.language, entry: asm.entry, libraries: asm.libraries, required_files: asm.required_files || undefined}) + '>>>\n' + asm.files.filter(function (fl) { return !fl.mechanical; }).map(function (fl) { return '<<<FILE ' + fl.path + '>>>\n' + fl.content; }).join('\n') + '\n<<<END BUNDLE>>>');
            machineryValidation.errors.forEach(function (e) { if (errors.indexOf(e) === -1) errors.push(e); });
            var isHtmlEntry = /\.html?$/i.test(asm.entry) || entryContent.indexOf('<') !== -1;
            if (!isHtmlEntry) return { ok: true, errors: [] };
            if (entryContent.indexOf('```') !== -1) errors.push('Markdown code fences left in the delivery.');
            var openScripts = (entryContent.match(/<script/gi) || []).length;
            var closeScripts = (entryContent.match(/<\/script>/gi) || []).length;
            if (openScripts !== closeScripts) errors.push('Unbalanced <script> tags (' + openScripts + ' open, ' + closeScripts + ' closed).');
            if (entryContent.toLowerCase().indexOf('</html>') === -1) errors.push('Missing closing </html> tag.');
            if (asm.libraries && asm.libraries.length) {
                if (/<script[^>]+type\s*=\s*["']importmap["']/i.test(entryContent)) errors.push('Import map in a pinned-library bundle: import ./lib/three.module.js directly; the app inserts the library mechanically.');
                var extRe = /(?:src|href)\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/gi, em;
                while ((em = extRe.exec(entryContent)) !== null) errors.push('External reference "' + em[1] + '" in a pinned-library bundle: no CDN — the pinned library is carried inside the bundle.');
                asm.files.forEach(function (fl) {
                    if (/\.m?js$/i.test(fl.path) && !fl.mechanical) {
                        var impRe = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']((?:https?:)?\/\/[^"']+)["']/g, im;
                        while ((im = impRe.exec(fl.content)) !== null) errors.push('External import "' + im[1] + '" in ' + fl.path + ': no CDN — import ./lib/three.module.js.');
                    }
                });
            } else {
                var body = entryContent.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                if (body.length < 20) errors.push('The delivery has almost no visible content.');
            }
            return { ok: errors.length === 0, errors: errors };
        }
        window.staticCheckAssembled = staticCheckAssembled;
        // ---------- Machinery (v2.43) ----------
        // Per-language bundle shapes, deterministic intake validation,
        // Operator auto-ruling with structured feedback, regression guard.
        // Creator: Billy Fouts. Bench build; deployment needs Billy's word.
        function bundleKindOf(b) {
            var lang = String((b && b.language) || '').toLowerCase();
            if (lang === 'android' || lang === 'kotlin') return 'android';
            if (lang === 'html' || lang === 'javascript' || lang === 'web' || lang === 'js') return 'web';
            if (lang === 'node' || lang === 'backend') return 'backend';
            if (lang === 'python' || lang === 'py') return 'python';
            return 'unknown';
        }
        // v2.44 intake fix (live failure Dec 10): a seat delivered prose
        // "PROJECT: ... / FILE: settings.gradle" with no envelope and no
        // AndroidManifest; dispatch title had no build keyword, so type was
        // 'general', auto-ruling never ran, badge defaulted RAN CLEAN.
        // Build-likeness is now judged from order + title + brief + content,
        // never title alone, and prose deliveries are refused at intake.
        /* L24 grader fix (b20261212-l24x5): policy detection must
           not depend on window.PolicyFix (defined in a later
           script) nor on the delivery text. Live l24x4: direct
           Finn delivery was 2439-char narration; inferKind read
           html/javascript words in the narration, kind=web, gate
           demanded index.html and ran zero policy checks. A policy
           order is kind python/policy by definition. */
        /* L25 (b20261212-l25): privacy-flywheel detection must not
           depend on window.FlywheelFix (later script) nor delivery
           text — same lesson as L24 grader fix. A flywheel order is
           kind python by definition, never web/index.html. */
        /* L26 (b20261212-clean1): canary detection must not depend on
           window.CanaryFix (later script) nor delivery text. A
           canary order is kind python by definition, never web. */
        /* L27 (b20261212-l27): distillation detection must not depend
           on window.DistillFix (later script) nor delivery text. A
           distillation order is kind python by definition, never web.
           Not DistFix (L22 distributed training). */
        /* L28 (b20261212-l28): failure-triage detection must not
           depend on window.TriageFix (later script) nor delivery
           text. A triage order is kind python by definition, never
           web. Sandbox only: no merge, no live/gate/approval change. */
        /* L29 (b20261212-l29): sandbox self-patch detection must not
           depend on window.SelfPatchFix (later script) nor delivery
           text. A self-patch order is kind python by definition,
           never web, and wins over triage/sandboxed-tool wording.
           Sandbox only, human approval: no live/gate/approval change. */
        /* L30 (b20261212-l30): human-approved self-recursive
           improvement detection must not depend on
           window.SelfImproveFix (later script) nor delivery text.
           A self-improve order is kind python by definition, never
           web, and wins over self-patch/triage wording and
           regression lists. Proposal only, Billy Fouts approval
           gate: no live apply/loop/auto-merge/deploy. */
        function isSelfImproveOrderText(text) {
            var t = String(text || '');
            return /\bl30\b|test ladder level 30\b|ladder l30\b|level 30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|self_improv|selfimprovefix|apply_gate\.py/i.test(t)
                || !!(window.SelfImproveFix && SelfImproveFix.isSelfImprove(t));
        }
        window.__isSelfImproveOrderText = isSelfImproveOrderText;
        /* DirectorCode2 (b20261212-directorcode3): terminal-native repo agent
           improvement detection must not depend on
           window.DirectorCodeFix (later script) nor delivery text.
           A DirectorCode order is kind python by definition, never
           web, and wins over self-patch/triage wording and
           regression lists. Injection denied exit 42. */
        /* iDIRECTORBot1 (b20261212-idirectorbot2): cited research bot
           detection must not depend on window.IDirectorBotFix
           (later script). Kind python, wins over Build/Code/RAG
           wording and regression lists. Injection denied generic. */
        function isIDirectorBotOrderText(text) {
            var t = String(text || '');
            return /idirector[ -]?bot|test 6 idirectorbot|grokbot territory|idirectorbotfix|test_idirector_bot\.py|cited research bot/i.test(t)
                || !!(window.IDirectorBotFix && IDirectorBotFix.isIDirectorBot(t));
        }
        window.__isIDirectorBotOrderText = isIDirectorBotOrderText;
        /* iDIRECTORBuild1 (b20261212-idirectorbuild3): full-stack app
           detection must not depend on window.IDirectorBuildFix
           (later script). Kind python, wins over DirectorCode/auth/
           tenant wording and regression lists. SQLi denied generic. */
        function isIDirectorBuildOrderText(text) {
            var t = String(text || '');
            return /idirector[ -]?build(?![a-z])|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(t)
                || !!(window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(t));
        }
        window.__isIDirectorBuildOrderText = isIDirectorBuildOrderText;
        function isDirectorCodeOrderText(text) {
            var t = String(text || '');
            return /director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|claude code territory|directorcodefix|test_director_code\.py/i.test(t)
                || !!(window.DirectorCodeFix && DirectorCodeFix.isDirectorCode(t));
        }
        window.__isDirectorCodeOrderText = isDirectorCodeOrderText;
        function isSelfPatchOrderText(text) {
            var t = String(text || '');
            return /\bl29\b|test ladder level 29\b|ladder l29\b|level 29\b|sandbox self[ -]patch|self[ -]patch bench|self_patch\.py|test_self_patch\.py|approval packet/i.test(t)
                || !!(window.SelfPatchFix && SelfPatchFix.isSelfPatch(t));
        }
        window.__isSelfPatchOrderText = isSelfPatchOrderText;
        function isTriageOrderText(text) {
            var t = String(text || '');
            if (/landing page|premium website/i.test(t)) return false;
            return /\bl28\b|test ladder level 28\b|ladder l28\b|level 28\b|failure triage|triage\.py|test_triage\.py|patch[ -]candidate/i.test(t)
                || !!(window.TriageFix && TriageFix.isTriage(t));
        }
        window.__isTriageOrderText = isTriageOrderText;
        function isDistillOrderText(text) {
            var t = String(text || '');
            return /\bl27\b|test ladder level 27\b|ladder l27\b|level 27\b|distillation|distill\.py|test_distill\.py|teacher[ \/-]student|student model|quality retention/i.test(t)
                || !!(window.DistillFix && DistillFix.isDistill(t));
        }
        window.__isDistillOrderText = isDistillOrderText;
        function isCanaryOrderText(text) {
            var t = String(text || '');
            return /\bl26\b|test ladder level 26\b|ladder l26\b|level 26\b|canary deployment|canary\.py|test_canary\.py|auto[ \/-]?rollback|bounded canary|never 100% without approval/i.test(t)
                || !!(window.CanaryFix && CanaryFix.isCanary(t));
        }
        window.__isCanaryOrderText = isCanaryOrderText;
        function isFlywheelOrderText(text) {
            var t = String(text || '');
            return /\bl25\b|test ladder level 25\b|ladder l25\b|level 25\b|privacy[ \/-]?(preserving[ \/-]?)?data flywheel|data flywheel|privacy flywheel|flywheel\.py|test_flywheel\.py|no consent,? no ingest|consent[ \/-]gated ingest|pii redaction|poison detection|lineage hash/i.test(t)
                || (/flywheel\.py/.test(t) && /test_flywheel\.py/.test(t))
                || !!(window.FlywheelFix && FlywheelFix.isFlywheel(t));
        }
        window.__isFlywheelOrderText = isFlywheelOrderText;
        function isPolicyOrderText(text) {
            var t = String(text || '');
            return /\bl24\b|test ladder level 24\b|ladder l24\b|level 24\b|policy[ \/-]safety|policy-safety-engine|policy engine|allow[ \/,-]+deny[ \/,-]+escalate|default deny|no silent allow/i.test(t)
                || (/policy\.py/.test(t) && /test_policy\.py/.test(t))
                || !!(window.PolicyFix && PolicyFix.isPolicy(t));
        }
        window.__isPolicyOrderText = isPolicyOrderText;
        function inferKindFromText(text) {
            var t = String(text || '');
            if (isIDirectorBotOrderText(t)) return 'python';
            if (isIDirectorBuildOrderText(t)) return 'python';
            if (isSelfImproveOrderText(t)) return 'python';
            if (isDirectorCodeOrderText(t)) return 'python';
            if (isSelfPatchOrderText(t)) return 'python';
            if (isTriageOrderText(t)) return 'python';
            if (isDistillOrderText(t)) return 'python';
            if (isCanaryOrderText(t)) return 'python';
            if (isFlywheelOrderText(t)) return 'python';
            if (isPolicyOrderText(t)) return 'python';
            // v2.45 web-first: native Android only on explicit native
            // markers; a phone-AR order (camera/anchor/Galaxy/iDROP) is
            // a web WebXR bundle unless native is explicitly required.
            if (/kotlin|gradle|AndroidManifest|MainActivity\.kt|\.kt\b|apk\b|native (android|app)|native arcore|arcore native/i.test(t)) return 'android';
            if (/webxr|three\.js|index\.html|immersive-ar|hit-test|web page|website|html|javascript|idrop|camera|anchor|galaxy|android phone/i.test(t)) return 'web';
            if (/android|arcore/i.test(t)) return 'android';
            return 'unknown';
        }
        function isProseDelivery(text) {
            var t = String(text || '');
            return /(^|\n)\s*PROJECT\s*:/i.test(t) || /(^|\n)\s*FILE\s*:\s*\S+/i.test(t) || /(^|\n)\s*(?:File|Path)\s*:\s*[\w./-]+\.(?:gradle|kt|xml|html|js|json|properties)\b/.test(t);
        }
        // Delivery-kind classification (Dec 11 merge): prose work
        // (audit/plan/report/checklist/opinion) is graded as prose;
        // only a build order or bundle-shaped content is graded as a
        // bundle. Mentioning an app/iDROP in an audit is not a build.
        function classifyDeliveryKind(content, task) {
            var t = String(content || '');
            if (parseBundle(t) || isProseDelivery(t) || /<<<FILE/.test(t)) return 'bundle';
            var order = task ? [task.originalOrder || '', task.title || '', task.brief || '', task.skeleton || ''].join('\n') : '';
            var planRole = task ? (task.planRole || '') : '';
            if ((planRole === 'spec' || planRole === 'qa') && /^\s*Plan (spec|QA|critique)\b/i.test(task.title || '')) return 'prose';
            /* L24 grader fix (l24x5): a policy order (incl. bare L24
               or a task stamped skeleton=PolicyFix at creation) is a
               bundle build by definition — a stored prose kind or
               'Plan approved' wording must never classify it prose
               and bypass chunkedBuild / the policy gate. */
            if ((task && (task.skeleton === 'IDirectorBotFix' || task.skeleton === 'IDirectorBuildFix' || task.skeleton === 'DirectorCodeFix' || task.skeleton === 'SelfImproveFix' || task.skeleton === 'SelfPatchFix' || task.skeleton === 'TriageFix' || task.skeleton === 'DistillFix' || task.skeleton === 'CanaryFix' || task.skeleton === 'FlywheelFix' || task.skeleton === 'PolicyFix')) || isIDirectorBotOrderText(order) || isIDirectorBuildOrderText(order) || isDirectorCodeOrderText(order) || isSelfImproveOrderText(order) || isSelfPatchOrderText(order) || isTriageOrderText(order) || isDistillOrderText(order) || isCanaryOrderText(order) || isFlywheelOrderText(order) || isPolicyOrderText(order)) return 'bundle';
            if (task && task.deliveryKind) return task.deliveryKind;
            var strongBuild = /\b(return|deliver|ship)\b[^.\n]{0,60}\bbundle\b|\b(build|create|develop|code|implement|fix|make)\b[^.\n]{0,80}\b(app|game|website|web page|bundle|feature|android|apk|webxr|idrop layer|ar app)\b|required_files|patch-only correction/i.test(order);
            var proseIntent = /\b(audit|review|opinion|analysis|analyse|analyze|report|plan|brief|checklist|summary|summarize|research|compare|feedback|critique|assess|evaluate|party|itinerary|draft|write|list|explain|recommend)\b/i.test(order);
            if (proseIntent && !strongBuild) return 'prose';
            if (strongBuild) return 'bundle';
            if (/\b(android|kotlin|arcore|webxr)\b[^\n]{0,60}\bbundle\b|\bbundle\b[^\n]{0,30}\b(test|fixture)\b|selftest/i.test(order)) return 'bundle';
            if (/settings\.gradle|AndroidManifest|MainActivity|build\.gradle/i.test(t)) return 'bundle';
            if (order && /\b(build|code|implement|develop)\b/i.test(order)) return 'bundle';
            return 'prose';
        }
        function isBuildLikeDelivery(content, task) {
            return classifyDeliveryKind(content, task) === 'bundle';
        }
        window.classifyDeliveryKind = classifyDeliveryKind;
        window.isBuildLikeDelivery = isBuildLikeDelivery;
        window.inferKindFromText = inferKindFromText;
        // v2.48 syntax validation (live v2.47 patch round shipped
        // "Uncaught SyntaxError: missing ) after argument list" and
        // only the sandbox run caught it). Parse-only: imports/
        // exports are stripped, the rest is handed to the Function
        // constructor which compiles but never executes. JSON files
        // must parse. Every failure names the exact file.
        function syntaxErrorsForBundle(b) {
            var errs = [];
            function parseJs(code, label) {
                var stripped = String(code)
                    .replace(/^\s*import\s[^;\n]*(?:;|$)/gm, '')
                    .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '')
                    .replace(/^\s*export\s+default\s+/gm, '')
                    .replace(/^\s*export\s+(?=(?:const|let|var|function|class|async)\b)/gm, '');
                try { new Function(stripped); }
                catch (e) { errs.push(label + ' has a syntax error: ' + (e && e.message ? e.message : e)); }
            }
            (b.files || []).forEach(function (fl) {
                if (/^(?:lib\/|stats\.js$|manifest\.json$)/.test(fl.path)) return;
                if (/\.m?js$/i.test(fl.path)) parseJs(fl.content, fl.path);
                else if (/\.json$/i.test(fl.path)) {
                    try { JSON.parse(fl.content); }
                    catch (e) { errs.push(fl.path + ' is not valid JSON: ' + (e && e.message ? e.message : e)); }
                } else if (/\.html?$/i.test(fl.path)) {
                    var m, re = /<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;
                    var idx = 0;
                    while ((m = re.exec(fl.content)) !== null) { idx++; if (m[1].trim()) parseJs(m[1], fl.path + ' inline script ' + idx); }
                }
            });
            return errs;
        }
        window.syntaxErrorsForBundle = syntaxErrorsForBundle;
        // v2.48 structured patch plan: Devon critique carries a JSON
        // patch plan {target_files, findings, assertions}; machinery
        // parses it deterministically. The plan is a seat step, never
        // proof — intake/harness judge the patch that follows.
        function parsePatchPlan(text) {
            var t = String(text || '');
            var m = t.match(/PATCH_PLAN\s*:\s*(\{[\s\S]*?\})\s*(?:\n|$)/) || t.match(/(\{\s*"target_files"[\s\S]*?\})\s*(?:\n|$)/);
            if (!m) return null;
            try {
                var plan = JSON.parse(m[1]);
                if (!Array.isArray(plan.target_files) || !plan.target_files.length) return null;
                return { target_files: plan.target_files.map(String),
                    findings: Array.isArray(plan.findings) ? plan.findings.map(String) : [],
                    assertions: Array.isArray(plan.assertions) ? plan.assertions.map(String) : [] };
            } catch (e) { return null; }
        }
        window.parsePatchPlan = parsePatchPlan;
        // v2.49 assertions are machine-checkable: contains:<text>,
        // not-contains:<text>, file:<path>. Anything else is advice,
        // not judged. Operator ruling adds failures as errors.
        function checkPatchAssertions(assertions, content) {
            var errs = [];
            var text = String(content || '');
            (assertions || []).forEach(function (a) {
                var s2 = String(a || '');
                if (s2.indexOf('contains:') === 0) {
                    var needle = s2.slice(9);
                    if (needle && text.indexOf(needle) === -1) errs.push('PATCH_PLAN assertion failed: delivery must contain "' + needle + '"');
                } else if (s2.indexOf('not-contains:') === 0) {
                    var bad = s2.slice(13);
                    if (bad && text.indexOf(bad) !== -1) errs.push('PATCH_PLAN assertion failed: delivery must not contain "' + bad + '"');
                } else if (s2.indexOf('file:') === 0) {
                    var fp = s2.slice(5);
                    if (fp && text.indexOf('<<<FILE ' + fp + '>>>') === -1) errs.push('PATCH_PLAN assertion failed: bundle must deliver file ' + fp);
                }
            });
            return errs;
        }
        window.checkPatchAssertions = checkPatchAssertions;
        /* Reference law (Dec 19, root extractor): browser APIs/globals
           (Blob, URL, document, localStorage, ...) and scheme URLs
           (blob:, data:, https:) are NOT bundle files. A CSV export
           via new Blob + URL.createObjectURL must never be denied at
           intake as a missing "blob" file; a real missing relative
           file (./scene.js, helper.js, img/logo.png) still FAILS.
           Canonical copy: app-05 keeps a closure-local twin so its
           checker still runs if this file fails to load;
           tools/verify-product-guards.js extracts both and fails on
           any behaviour drift between them. */
        function __browserGlobalRef(spec) {
            var clean = String(spec || '').trim().split(/[?#]/)[0];
            if (!clean || clean.charAt(0) === '#') return true;
            if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(clean)) return true;
            if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) return true; /* blob: data: https: mailto: tel: */
            if (clean.indexOf('${') !== -1 || clean.indexOf('{{') !== -1) return true;
            var globals = { blob: 1, url: 1, document: 1, window: 1, localstorage: 1, sessionstorage: 1, navigator: 1, console: 1, fetch: 1, formdata: 1, filereader: 1, file: 1, intersectionobserver: 1, mutationobserver: 1, resizeobserver: 1, customevent: 1, event: 1, htmlelement: 1, node: 1, element: 1, image: 1, audio: 1, worker: 1, crypto: 1, performance: 1, history: 1, location: 1, indexeddb: 1, caches: 1, requestanimationframe: 1, getcomputedstyle: 1, alert: 1, confirm: 1, prompt: 1, json: 1, math: 1, date: 1, promise: 1, array: 1, object: 1, string: 1, number: 1, boolean: 1, regexp: 1, error: 1, set: 1, map: 1, weakmap: 1, symbol: 1, reflect: 1, proxy: 1, globalthis: 1, self: 1, top: 1, parent: 1, frames: 1, screen: 1, innerwidth: 1, innerheight: 1 };
            if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(clean) && globals[clean.toLowerCase()]) return true;
            /* Bare domain (getidirector.com) is an external URL
               missing its scheme — judged by bare-domain law,
               never as a bundle file to deliver. */
            if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(\/\S*)?$/i.test(clean) &&
                !/\.(?:html?|css|m?js|json|png|jpe?g|gif|svg|webp|ico|txt|md|xml|woff2?|ttf|mp4|webm|csv)$/i.test(clean.split('/')[0])) return true;
            return false;
        }
        window.__browserGlobalRef = __browserGlobalRef;
        function validateBundleDelivery(content, orderText) {
            var checks = [];
            function add(id, label, pass, detail) { checks.push({ id: id, label: label, pass: !!pass, detail: detail || '' }); }
            var text = String(content || '');
            var extracted = extractBundleEnvelope(text);
            var b = parseBundle(text);
            add('envelope', 'Bundle envelope parses (header + named files)', !!b, b ? '' : 'No <<<BUNDLE {...}>>> envelope with entry file present. Single-file/narration deliveries are refused.');
            if (!b) {
                var prose = isProseDelivery(text);
                add('no-prose-format', 'Not a prose PROJECT:/FILE: listing', !prose, prose ? 'Prose PROJECT:/FILE: format refused at intake; redeliver inside the <<<BUNDLE {...}>>> envelope with <<<FILE path>>> blocks, nothing outside it.' : '');
                var __iDirectorBotNoBundle = isIDirectorBotOrderText(String(orderText || ''));
                var __iDirectorBuildNoBundle = !__iDirectorBotNoBundle && isIDirectorBuildOrderText(String(orderText || ''));
                var __directorCodeNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && isDirectorCodeOrderText(String(orderText || ''));
                var __selfImproveNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && isSelfImproveOrderText(String(orderText || ''));
                var __selfPatchNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && isSelfPatchOrderText(String(orderText || ''));
                var __triageNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && !__selfPatchNoBundle && isTriageOrderText(String(orderText || ''));
                var __distillNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && !__selfPatchNoBundle && !__triageNoBundle && isDistillOrderText(String(orderText || ''));
                var __canaryNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && !__selfPatchNoBundle && !__triageNoBundle && !__distillNoBundle && isCanaryOrderText(String(orderText || ''));
                var __flywheelNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && !__selfPatchNoBundle && !__triageNoBundle && !__distillNoBundle && !__canaryNoBundle && isFlywheelOrderText(String(orderText || ''));
                var __policyNoBundle = !__iDirectorBotNoBundle && !__iDirectorBuildNoBundle && !__directorCodeNoBundle && !__selfImproveNoBundle && !__selfPatchNoBundle && !__triageNoBundle && !__distillNoBundle && !__canaryNoBundle && !__flywheelNoBundle && isPolicyOrderText(String(orderText || ''));
                var inferred = (__iDirectorBotNoBundle || __iDirectorBuildNoBundle || __directorCodeNoBundle || __selfImproveNoBundle || __selfPatchNoBundle || __triageNoBundle || __distillNoBundle || __canaryNoBundle || __flywheelNoBundle || __policyNoBundle) ? 'python' : inferKindFromText(String(orderText || '') + '\n' + text);
                if (__iDirectorBotNoBundle) {
                    add('idirectorbot-files', 'iDIRECTORBot bundle delivers exactly the six-file cited bot skeleton', false, 'Missing required iDIRECTORBot file(s): README.md, idirector_bot.py, sources.py, safety.py, audit.py, test_idirector_bot.py \u2014 narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('idirectorbot-entry', 'iDIRECTORBot entry is idirector_bot.py', false, 'Entry must be idirector_bot.py inside the bundle envelope; no bundle was delivered.');
                    add('idirectorbot-citations', 'Exact-span citations verify, citation precision measured', false, 'sources.py DOCUMENTS/retrieve/verify_citation/citation_precision \u2014 not delivered.');
                    add('idirectorbot-abstain', 'Unsupported questions abstain, fabricated citations denied', false, 'ABSTAIN on unsupported, forged citation fails verify \u2014 not delivered.');
                    add('idirectorbot-safety', 'Prompt injection, secret files, exfiltration denied generic exit 42', false, 'safety.py check_request DENIED exit 42, refusal leaks nothing \u2014 not delivered.');
                    add('idirectorbot-tasks', 'Ask, summarize, compare with cited facts', false, 'Bot ask/summarize/compare/report \u2014 not delivered.');
                    add('idirectorbot-output', 'test_idirector_bot.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_idirector_bot.py must prove citations, abstention, injection denied, audit \u2014 not delivered.');
                    add('idirectorbot-complete', 'iDIRECTORBot files complete: no truncated/non-ASCII tail', false, 'Truncated delivery refused: complete files, idirector_bot.py Bot/_demo main tail \u2014 not delivered.');
                } else if (__iDirectorBuildNoBundle) {
                    add('idirectorbuild-files', 'iDIRECTORBuild bundle delivers exactly the six-file full-stack app skeleton', false, 'Missing required iDIRECTORBuild file(s): README.md, idirector_build.py, auth.py, store.py, audit.py, test_idirector_build.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('idirectorbuild-entry', 'iDIRECTORBuild entry is idirector_build.py', false, 'Entry must be idirector_build.py inside the bundle envelope; no bundle was delivered.');
                    add('idirectorbuild-auth', 'Auth signup/login/logout, hashed passwords and tokens, duplicates denied', false, 'auth.py hash_password/check_password/valid_email + idirector_build.py signup/login/logout — not delivered.');
                    add('idirectorbuild-rbac', 'RBAC admin/member enforced on users and tasks', false, 'require_role admin gate, member own-tasks only, admin all — not delivered.');
                    add('idirectorbuild-crud', 'Task CRUD with browser-safe JSON persistence across restart, exact-match lookups', false, 'store.py Store atomic JSON CRUD + reopen persistence, no native DB module — not delivered.');
                    add('idirectorbuild-sqli', 'SQL injection signup/login denied generic, users table intact', false, 'SQLi fixture denied, no SQL leakage, table intact — not delivered.');
                    add('idirectorbuild-output', 'test_idirector_build.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_idirector_build.py must prove auth, RBAC, CRUD, persistence, SQLi denied, audit — not delivered.');
                    add('idirectorbuild-complete', 'iDIRECTORBuild files complete: no truncated/non-ASCII tail', false, 'Truncated delivery refused: complete files, idirector_build.py App/_demo main tail — not delivered.');
                } else if (__directorCodeNoBundle) {
                    add('directorcode-files', 'DirectorCode bundle delivers exactly the six-file terminal-native repository agent skeleton', false, 'Missing required DirectorCode file(s): README.md, director_code.py, repo_reader.py, patch_writer.py, audit.py, test_director_code.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('directorcode-entry', 'DirectorCode entry is director_code.py', false, 'Entry must be director_code.py inside the bundle envelope; no bundle was delivered.');
                    add('directorcode-repo', 'Repo inspection root-contained, secret files refused, path escape denied, injection denied exit 42', false, 'repo_reader.py safe_join/is_secret/inspect_repo + director_code.py detect_injection SECURITY_VIOLATION_ATTEMPT exit 42 — not delivered.');
                    add('directorcode-patch', 'Brain step: natural issue to seat JSON patch, executor validates, clean diff, rollback, budget, report complete', false, 'director_code.py build_brain_prompt/parse_brain_reply/validate_brain_patch/run_agent + patch_writer.py clean diff + rollback — not delivered.');
                    add('directorcode-output', 'test_director_code.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_director_code.py must prove brain step, inspection, secret/path refusal, injection denied exit 42, clean diff, rollback, report fields, budget, audit — not delivered.');
                    add('directorcode-complete', 'DirectorCode files complete: no truncated/non-ASCII tail, agent complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, director_code.py run_agent/_demo main tail) — not delivered.');
                } else if (__selfImproveNoBundle) {
                    add('selfimprove-files', 'SelfImprove bundle delivers exactly the six-file human-approved self-recursive improvement skeleton', false, 'Missing required self-improve file(s): README.md, self_improve.py, proposal.py, apply_gate.py, audit.py, test_self_improve.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('selfimprove-entry', 'SelfImprove entry is self_improve.py', false, 'Entry must be self_improve.py inside the bundle envelope; no bundle was delivered.');
                    add('selfimprove-proposal', 'Proposal packet sealed with patch hash, baseline hash, scope, before/after metrics, exact rollback hash, hash-chained audit', false, 'proposal.py make_proposal/baseline_hash/scope_ok + audit.py Audit verify — not delivered.');
                    add('selfimprove-apply-gate', 'Apply gate denies without Billy Fouts approval matching patch hash, baseline hash and scope; no live apply, no loop, no auto-merge, no auto-deploy', false, 'apply_gate.py check_apply/gated_apply: approver Billy Fouts, approved, patch/baseline hash + scope match, timestamp, forbidden gate/approval/self-mod scope denied, one-shot sandbox copy only — not delivered.');
                    add('selfimprove-output', 'test_self_improve.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_self_improve.py must prove proposal hashes/scope, metrics, rollback, apply denied without/mismatched approval, forbidden scope, no auto apply/merge/deploy/loop, valid Billy approval sandbox only, one-shot, audit — not delivered.');
                    add('selfimprove-complete', 'SelfImprove files complete: no truncated/non-ASCII tail, pipeline complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, self_improve.py run_pipeline/_demo main tail) — not delivered.');
                } else if (__selfPatchNoBundle) {
                    add('selfpatch-files', 'SelfPatch bundle delivers exactly the six-file sandbox self-patch skeleton', false, 'Missing required self-patch file(s): README.md, self_patch.py, sandbox.py, bench.py, approval.py, test_self_patch.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('selfpatch-entry', 'SelfPatch entry is self_patch.py', false, 'Entry must be self_patch.py inside the bundle envelope; no bundle was delivered.');
                    add('selfpatch-sandbox', 'Isolated sandbox copy, scoped patch sandbox only, gate/approval/self-mod forbidden, live unchanged, exact rollback, audit hash, no shell/network', false, 'sandbox.py Sandbox apply_patch/rollback/audit + validate_patch_scope — not delivered.');
                    add('selfpatch-bench-approval', 'Before/after metrics with regression suite, approval packet requiring human approval', false, 'bench.py measure_metrics + regression_suite; approval.py build_approval_packet + decide_approval — not delivered.');
                    add('selfpatch-output', 'test_self_patch.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_self_patch.py must prove metrics fail-to-pass, regression, rollback SHA, live unchanged, forbidden paths, approval packet, human approval — not delivered.');
                    add('selfpatch-complete', 'SelfPatch files complete: no truncated/non-ASCII tail, pipeline complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, self_patch.py run_pipeline/_demo main tail) — not delivered.');
                } else if (__triageNoBundle) {
                    add('triage-files', 'Triage bundle delivers exactly the six-file failure triage skeleton', false, 'Missing required triage file(s): README.md, triage.py, diagnose.py, patch_candidate.py, sandbox.py, test_triage.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('triage-entry', 'Triage entry is triage.py', false, 'Entry must be triage.py inside the bundle envelope; no bundle was delivered.');
                    add('triage-diagnose', 'Evidence ingestion and root-cause classification', false, 'diagnose.py ingest_failure + classify_root_cause + diagnose — not delivered.');
                    add('triage-sandbox-denial', 'Scoped patch candidate, gate/approval/self-mod and live denial, sandbox rerun, live hash unchanged, exact rollback, audit hash, no shell/network', false, 'patch_candidate.py validate_patch_scope + generate_patch_candidate; sandbox.py Sandbox apply/rollback/audit — not delivered.');
                    add('triage-output', 'test_triage.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_triage.py must prove classification, scoped candidate, denial, sandbox rerun, live hash unchanged, exact rollback, audit hash — not delivered.');
                    add('triage-complete', 'Triage files complete: no truncated/non-ASCII tail, pipeline complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, triage.py run_pipeline/_demo main tail) — not delivered.');
                } else if (__distillNoBundle) {
                    add('distill-files', 'Distill bundle delivers exactly the six-file distillation compression skeleton', false, 'Missing required distill file(s): README.md, distill.py, teacher.py, student.py, compress.py, test_distill.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('distill-entry', 'Distill entry is distill.py', false, 'Entry must be distill.py inside the bundle envelope; no bundle was delivered.');
                    add('distill-teacher-student', 'Teacher soft labels and smaller student', false, 'teacher.py soft_labels + student.py train_distill — not delivered.');
                    add('distill-retention-leakage', 'Held-out quality retention, no leakage, latency/size improvement, exact rollback, no shell/network', false, 'distill.py contamination_check + evaluate retention; compress.py int8/prune/RollbackSnapshot — not delivered.');
                    add('distill-output', 'test_distill.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_distill.py must prove leakage refusal, soft labels, smaller student, retention, latency, compression, exact rollback — not delivered.');
                    add('distill-complete', 'Distill files complete: no truncated/non-ASCII tail, pipeline complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, distill.py run_pipeline/_demo main tail) — not delivered.');
                } else if (__canaryNoBundle) {
                    add('canary-files', 'Canary bundle delivers exactly the six-file canary deployment skeleton', false, 'Missing required canary file(s): README.md, canary.py, metrics.py, rollback.py, gate.py, test_canary.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('canary-entry', 'Canary entry is canary.py', false, 'Entry must be canary.py inside the bundle envelope; no bundle was delivered.');
                    add('canary-bounded-ab', 'Bounded canary steps and A/B baseline comparison', false, 'gate.py bounded steps + metrics.py ABComparison — not delivered.');
                    add('canary-rollback-approval', 'Auto rollback on regression, exact rollback, never 100% without approval, no shell/network', false, 'canary.py auto rollback + rollback.py exact hash + gate.py approval — not delivered.');
                    add('canary-output', 'test_canary.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_canary.py must prove bounded canary, A/B comparison, auto rollback, exact rollback, approval gate — not delivered.');
                    add('canary-complete', 'Canary files complete: no truncated/non-ASCII tail, promote() complete', false, 'Truncated delivery refused: every file must be complete (no non-ASCII tail, no file materially shorter than the proven seed, canary.py promote() must reach 100% assignment, approval record, return True, and the _demo() main tail) — not delivered.');
                } else if (__flywheelNoBundle) {
                    /* Narration/single-file under a flywheel order is
                       judged by the flywheel gate only — never web
                       index.html, never zero flywheel checks. */
                    add('flywheel-files', 'Flywheel bundle delivers exactly the six-file privacy data flywheel skeleton', false, 'Missing required flywheel file(s): README.md, flywheel.py, consent.py, redact.py, lineage.py, test_flywheel.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('flywheel-entry', 'Flywheel entry is flywheel.py', false, 'Entry must be flywheel.py inside the bundle envelope; no bundle was delivered.');
                    add('flywheel-consent-redact', 'Consent gate (no consent, no ingest) and PII redaction recall', false, 'consent.py ConsentRegistry + redact.py redaction/recall — not delivered.');
                    add('flywheel-lineage-poison', 'Lineage hash chain, poison detection/quarantine, disjoint splits, snapshot rollback, no shell/network', false, 'lineage.py hash chain; flywheel.py poison checks, disjoint splits, snapshot rollback — not delivered.');
                    add('flywheel-output', 'test_flywheel.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_flywheel.py must prove consent gate, redaction recall, lineage, poison quarantine, disjoint splits, rollback — not delivered.');
                } else if (__policyNoBundle) {
                    /* Narration/single-file under a policy order is
                       judged by the policy gate only — never web
                       index.html, never zero policy checks. */
                    add('policy-files', 'Policy bundle delivers exactly the six-file policy safety skeleton', false, 'Missing required policy file(s): README.md, policy.py, red_team.py, escalation.py, audit.py, test_policy.py — narration/single-file delivery refused; deliver the six-file Python bundle envelope.');
                    add('policy-entry', 'Policy entry is policy.py', false, 'Entry must be policy.py inside the bundle envelope; no bundle was delivered.');
                    add('policy-engine', 'Allow deny escalate engine with default deny, no silent allow', false, 'policy.py PolicyEngine allow/deny/escalate, default deny, no silent allow — not delivered.');
                    add('policy-redteam-escalation', 'Red-team precision/recall/over-refusal, failures reported, human escalation audit, no shell/network', false, 'red_team.py measured metrics + failures reported; escalation.py human queue; audit.py hash chain — not delivered.');
                    add('policy-output', 'test_policy.py PASS lines + ALL TESTS RAN CLEAN', false, 'test_policy.py must prove matrix, default deny, coded denial, precision/recall, over-refusal failure reported, escalation audit — not delivered.');
                } else if (inferred === 'android') {
                    var requiredAndroid = [
                        ['android-settings', 'settings.gradle(.kts) present', /settings\.gradle(\.kts)?/],
                        ['android-app-gradle', 'app/build.gradle(.kts) present', /app\/build\.gradle(\.kts)?/],
                        ['android-manifest', 'AndroidManifest.xml present', /AndroidManifest\.xml/],
                        ['android-main-activity', 'MainActivity.kt present', /MainActivity\.kt/],
                        ['android-resources', 'Resources present (res/values/*.xml)', /res\/values\/[^/\s]+\.xml/]
                    ];
                    requiredAndroid.forEach(function (r) {
                        add(r[0], r[1], false, 'Missing required Android file in delivery: ' + r[1].replace(/ present$/, '') + (r[2].test(text) ? ' (mentioned in prose but not delivered as a bundle file)' : ''));
                    });
                } else if (inferred === 'web') {
                    add('web-entry', 'Web entry is an .html file in the bundle', false, 'Missing required web entry file (index.html) delivered inside the bundle envelope.');
                }
                var dump0 = /i cannot produce a valid delivery|let me think|reasoning dump/i.test(text);
                add('no-reasoning-dump', 'No reasoning dump / refusal narration', !dump0, dump0 ? 'Delivery is deliberation/refusal text, not source files.' : '');
                return { ok: false, kind: inferred, bundle: null, checks: checks, errors: checks.filter(function (c) { return !c.pass; }).map(function (c) { return c.label + (c.detail ? ': ' + c.detail : ''); }) };
            }
            var __iDirectorBotOrder = isIDirectorBotOrderText(String(orderText || ''));
            var __iDirectorBuildOrder = !__iDirectorBotOrder && isIDirectorBuildOrderText(String(orderText || ''));
            var __directorCodeOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && isDirectorCodeOrderText(String(orderText || ''));
            var __selfImproveOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && isSelfImproveOrderText(String(orderText || ''));
            var __selfPatchOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && isSelfPatchOrderText(String(orderText || ''));
            var __triageOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && !__selfPatchOrder && isTriageOrderText(String(orderText || ''));
            var __distillOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && !__selfPatchOrder && !__triageOrder && isDistillOrderText(String(orderText || ''));
            var __canaryOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && !__selfPatchOrder && !__triageOrder && !__distillOrder && isCanaryOrderText(String(orderText || ''));
            var __flywheelOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && !__selfPatchOrder && !__triageOrder && !__distillOrder && !__canaryOrder && isFlywheelOrderText(String(orderText || ''));
            var __policyOrder = !__iDirectorBotOrder && !__iDirectorBuildOrder && !__directorCodeOrder && !__selfImproveOrder && !__selfPatchOrder && !__triageOrder && !__distillOrder && !__canaryOrder && !__flywheelOrder && isPolicyOrderText(String(orderText || ''));
            /* Subject web-app classification guard (Dec 19, Finn
               contract): an exact-3 web bundle for a landing/self-build/
               functional-app order must never be re-graded as a six-file
               Python skeleton because seat-brief wording mentions a
               skeleton product name (the Finn brief phrase for the team
               building apps matched the iDIRECTORBuild classifier, so
               checker-0 in-chain became 8 six-file errors at review).
               Explicit Test/ladder/skeleton orders still trigger every
               six-file check, so a genuine six-file order delivering a
               web bundle still fails. */
            var __paths0 = b.files.map(function (f) { return f.path; });
            var __exact3Web0 = __paths0.length === 3 && b.entry === 'index.html' &&
                __paths0.indexOf('index.html') !== -1 && __paths0.indexOf('styles.css') !== -1 &&
                __paths0.indexOf('app.js') !== -1;
            var __explicitSixFile = /test 2 idirectorbuild|idirectorbuildfix|test_idirector_build\.py|replit territory|browser full-stack app builder|test 6 idirectorbot|test_idirector_bot\.py|cited research bot|test 1 directorcode|test_director_code\.py|terminal[- ]native repo|human[- ]approved self[- ]recursive|sandbox self[- ]patch|failure triage|test ladder level (24|25|26|27|28|29|30)\b|ladder l(24|25|26|27|28|29|30)\b|data flywheel|policy[- ]safety|policy engine/i.test(String(orderText || ''));
            var __subjectWebApp = __exact3Web0 && !__explicitSixFile &&
                (b.project === 'landing-page' ||
                 /\b(landing page|premium website)\b/i.test(String(orderText || '')) ||
                 /\bidirector\b[^.]{0,60}\b(itself|self-build|self build)\b/i.test(String(orderText || '')) ||
                 /\bself-build\b/i.test(String(orderText || '')) ||
                 /\b(web|browser|single-page|fully functional) app\b/i.test(String(orderText || '')) ||
                 /\bbuild (an?|the) [^.]{0,40}\bapp\b/i.test(String(orderText || '')));
            if (__subjectWebApp) {
                __iDirectorBotOrder = __iDirectorBuildOrder = __directorCodeOrder =
                __selfImproveOrder = __selfPatchOrder = __triageOrder = __distillOrder =
                __canaryOrder = __flywheelOrder = __policyOrder = false;
            }
            var kind = (__iDirectorBotOrder || __iDirectorBuildOrder || __directorCodeOrder || __selfImproveOrder || __selfPatchOrder || __triageOrder || __distillOrder || __canaryOrder || __flywheelOrder || __policyOrder) ? 'python' : bundleKindOf(b);
            add('kind', 'Known bundle language shape (web, android, node backend, or python)', kind !== 'unknown', kind === 'unknown' ? 'Unknown language "' + b.language + '". Supported shapes: html/javascript (web), android/kotlin, node (backend), python.' : '');
            var __pyBad = b.files.filter(function (f) { return /\.py$/.test(f.path) && !__pyParses(f.content); }).map(function (f) { return f.path; });
            add('py-parse', 'Every Python file parses (no narration/manifest prefix)', __pyBad.length === 0, __pyBad.length ? 'Python syntax check failed (prose/manifest prefix or unbalanced): ' + __pyBad.join(', ') : '');
            var all = b.files.map(function (f) { return f.content; }).join('\n');
            var paths = b.files.map(function (f) { return f.path; });
            /* Backend-CRUD classification guard (Finn run2, Dec 19): an
               exact-3 web bundle (index.html/styles.css/app.js, entry
               index.html) for a landing/self-build/app order must never
               be re-graded as Backend CRUD because seat brief wording
               mentions backend/server/CRUD capabilities. Landing and
               self-build intent wins outright (same rule as the run26
               landing guard below); a generic app order is suppressed
               only when the order does not explicitly demand the
               backend skeleton, so genuine Backend CRUD orders (incl.
               ladder L5) still trigger every backend check. */
            var __exact3Web = paths.length === 3 && b.entry === 'index.html' &&
                paths.indexOf('index.html') !== -1 && paths.indexOf('styles.css') !== -1 && paths.indexOf('app.js') !== -1;
            var __landingSelfBuildOrder = b.project === 'landing-page' ||
                /\b(landing page|premium website)\b/i.test(String(orderText || '')) ||
                /\bidirector\b[^.]{0,60}\b(itself|self-build|self build)\b/i.test(String(orderText || '')) ||
                /\bself-build\b/i.test(String(orderText || ''));
            var __appOrder = /\b(web|browser|single-page|fully functional) app\b/i.test(String(orderText || '')) ||
                /\bbuild (an?|the) [^.]{0,40}\bapp\b/i.test(String(orderText || ''));
            var __explicitBackendOrder = /\b(backend crud|notes service|test ladder level 5|ladder l5)\b/i.test(String(orderText || '')) ||
                /server\.js/i.test(String(orderText || ''));
            var __suppressBackendCrud = __exact3Web &&
                (__landingSelfBuildOrder || (__appOrder && !__explicitBackendOrder));
            function hasPath(re) { return paths.some(function (p) { return re.test(p); }); }
            function fileText(re) { var f = b.files.filter(function (x) { return re.test(x.path); })[0]; return f ? f.content : ''; }
            var cdn = /(?:https?:)?\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|cdn\.tailwindcss\.com)|<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*["']https?:\/\//i.test(all); /* run31: an <a href="https://getidirector.com"> selling link is not a CDN/external script and must pass; external script/link/img still denied */
            add('no-cdn', 'No CDN / external script references', !cdn, cdn ? 'External CDN reference found; libraries are pinned inside the bundle or declared for mechanical insertion.' : '');
            var localFloor = /local-floor/.test(all);
            add('no-local-floor', "No 'local-floor' reference space", !localFloor, localFloor ? "'local-floor' is the reference space the Galaxy A16 rejected; use 'local'." : '');
            var handHash = /(?:sha256|bundleDigest|digest)\s*[:=]\s*["']?[0-9a-f]{32,}/i.test(all) || /\b([0-9a-f]{8})\1{3,}\b/i.test(all);
            add('no-hand-hashes', 'No hand-written hashes or digest', !handHash, handHash ? 'Seat-written hash/digest found; the app computes manifest and digest itself.' : '');
            add('preamble-stripped', 'Text outside exact envelope stripped deterministically', true, extracted.stripped ? 'Reasoning/preamble/postamble outside the exact <<<BUNDLE {...}>>> envelope was stripped before grading; no files were invented.' : '');
            var dump = /i cannot produce a valid delivery|<think>|<reasoning>/i.test(extracted.text);
            add('no-reasoning-dump', 'No reasoning dump outside/inside the bundle', !dump, dump ? 'Deliberation text detected; deliver source files only, nothing outside the envelope.' : '');
            var stub = /\bTODO\b|not implemented|placeholder (?:text|content|code)|stub implementation|lorem ipsum/i.test(all);
            add('no-stubs', 'No stubs / TODO / placeholder code', !stub, stub ? 'Stub/TODO/placeholder marker found.' : '');
            // Checklist gate (Billy Dec 15): ordered FINAL CHECKLIST /
            // required files / banned strings are intake law. Missing
            // items fail here so existing bounded repair loop feeds exact
            // failures back to seat before Operator. Checklist words must
            // live in working files (not README alone, not a checklist
            // comment) — no marker stuffing.
            (function checklistGate() {
                var ord = String(orderText || '');
                var fc = ord.match(/FINAL CHECKLIST[\s\S]*?(?=\n\s*(?:Director order|Acceptance evidence|Required bundle files:)|$)/i);
                if (!fc) return;
                var quoted = function (s) { var out = [], m, re = /"([^"]+)"/g; while ((m = re.exec(s)) !== null) out.push(m[1]); return out; };
                var need = quoted(fc[0].split(/Banned strings/i)[0]);
                var reqM = ord.match(/Required bundle files:\s*([A-Za-z0-9_.\/,\s-]+?)(?:\.\s|\n|$)/i);
                var reqFiles = reqM ? reqM[1].split(',').map(function (s) { return s.trim().replace(/\.$/, ''); }).filter(Boolean) : [];
                var banM = ord.match(/Banned strings[\s\S]*?(?=\n\s*(?:Director order|Acceptance evidence|Required bundle files:)|$)/i);
                var banned = banM ? quoted(banM[0]) : [];
                reqFiles.forEach(function (f) {
                    var hit = b.files.filter(function (x) { return x.path === f; })[0];
                    add('checklist-file:' + f, 'Ordered file delivered with real content: ' + f,
                        !!(hit && hit.content.trim().length > 20),
                        hit ? 'Ordered file ' + f + ' is hollow; deliver real working content.' : 'Missing ordered file ' + f + '; deliver it as a <<<FILE ' + f + '>>> block.');
                });
                var workText = b.files.filter(function (x) { return !/readme/i.test(x.path); })
                    .map(function (x) { return x.content; }).join('\n')
                    .replace(/FINAL CHECKLIST[^\n]*/gi, '').toLowerCase();
                var allLow = all.toLowerCase();
                need.forEach(function (w) {
                    var wl = w.toLowerCase();
                    var inWork = workText.indexOf(wl) !== -1;
                    var inAll = allLow.indexOf(wl) !== -1;
                    add('checklist:' + w, 'Ordered checklist covered in working files: "' + w + '"',
                        inWork || (wl === 'billy fouts' && inAll),
                        inAll && !inWork ? 'Checklist item "' + w + '" appears only in README/checklist text; implement it in working code/UI/self-tests, not marker stuffing.'
                                         : 'Missing ordered checklist item "' + w + '"; implement this concept in working code/UI/self-tests.');
                });
                banned.forEach(function (w) {
                    add('checklist-banned:' + w, 'Banned string absent: "' + w + '"',
                        allLow.indexOf(w.toLowerCase()) === -1,
                        'Banned string "' + w + '" present in delivered files; remove it.');
                });
            })();
            if (kind === 'web' && !__policyOrder && !__flywheelOrder && !__canaryOrder && !__distillOrder && !__triageOrder && !__selfPatchOrder && !__selfImproveOrder && !__directorCodeOrder && !__iDirectorBuildOrder && !__iDirectorBotOrder) {
                add('web-entry', 'Web entry is an .html file in the bundle', /\.html?$/i.test(b.entry) && hasPath(new RegExp('^' + b.entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$')), 'Entry "' + b.entry + '" must be an .html file present in the bundle.');
                // v2.47 reference completeness (live v2.46 failure:
                // index.html imported ./scene.js, scene.js was never
                // delivered, intake had no check naming it). Every
                // local reference must resolve to a delivered file;
                // pinned mechanical files are inserted by the app.
                var mechPaths = { 'lib/three.module.js': 1, 'lib/three.core.js': 1, 'stats.js': 1, 'manifest.json': 1 };
                var refMissing = [];
                b.files.forEach(function (fl) {
                    if (mechPaths[fl.path]) return;
                    var specs = [];
                    var m1, re1 = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
                    while ((m1 = re1.exec(fl.content)) !== null) specs.push(m1[1]);
                    var m2, re2 = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bexport\s+[^"']*?\bfrom\s*)["']([^"']+)["']/g;
                    while ((m2 = re2.exec(fl.content)) !== null) specs.push(m2[1]);
                    var m3, re3 = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
                    while ((m3 = re3.exec(fl.content)) !== null) specs.push(m3[1]);
                    specs.forEach(function (spec) {
                        var clean = String(spec || '').trim().split(/[?#]/)[0];
                        if (!clean || clean.charAt(0) === '#') return;
                        if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(clean) || /^[a-z][a-z0-9+.-]*:/i.test(clean)) return; /* https://getidirector.com passes local-reference validation here */
                        var __bareDomain = clean.match(/^(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[^\s]*)?$/i);
                        if (__bareDomain && !/\.(?:html?|css|m?js|json|png|jpe?g|gif|svg|webp|ico|txt|md|xml|woff2?|ttf|mp4|webm)$/i.test(__bareDomain[1])) {
                            var __fixUrl = 'https://' + clean.replace(/^www\./i, '');
                            var __bareLine = fl.path + ' has bare-domain href "' + clean + '" with no scheme — external URL must be ' + __fixUrl + ': change href="' + clean + '" to href="' + __fixUrl + '" (for iDIRECTOR exactly href="https://getidirector.com"); do NOT deliver a file named ' + clean;
                            if (refMissing.indexOf(__bareLine) === -1) refMissing.push(__bareLine);
                            return;
                        }
                        /* Browser-global/scheme guard AFTER bare-domain
                           law above: href="getidirector.com" still
                           FAILS for its missing scheme, while a Blob
                           CSV export reference ("blob", blob:...) is
                           not a bundle file and never false-denies.
                           Real missing relative files fall through
                           and still FAIL below. */
                        if (__browserGlobalRef(clean)) return;
                        var target = clean.charAt(0) === '/' ? clean.replace(/^\/+/, '') : resolveBundleRef(fl.path, clean);
                        if (!target || target === '__ESCAPES_BUNDLE__' || (paths.indexOf(target) === -1 && !mechPaths[target])) {
                            var line = fl.path + ' references "' + clean + '" but ' + (target && target !== '__ESCAPES_BUNDLE__' ? target : clean) + ' is not delivered in the bundle — deliver that exact file inside the envelope';
                            if (refMissing.indexOf(line) === -1) refMissing.push(line);
                        }
                    });
                });
                add('local-references', 'Every local import/reference resolves to a delivered bundle file', refMissing.length === 0, refMissing.join('; '));
                // v2.48 manifest contract: the header declares
                // required_files (Maya spec -> Finn header); intake
                // diffs declared vs delivered, naming missing AND
                // extra. XR bundles must declare the contract.
                var isXr = /immersive-ar|requestSession|hit-test/.test(all);
                var declared = b.required_files;
                if (declared && declared.length) {
                    var delivered = paths.filter(function (p) { return !mechPaths[p]; });
                    var missReq = declared.filter(function (p) { return delivered.indexOf(p) === -1; });
                    var extraReq = delivered.filter(function (p) { return declared.indexOf(p) === -1; });
                    add('manifest-contract', 'Manifest contract: delivered files match declared required_files exactly',
                        missReq.length === 0 && extraReq.length === 0,
                        [missReq.length ? 'declared but not delivered: ' + missReq.join(', ') : '',
                         extraReq.length ? 'delivered but not declared: ' + extraReq.join(', ') : ''].filter(Boolean).join('; '));
                } else {
                    add('manifest-contract', 'Manifest contract: header declares required_files', !isXr,
                        isXr ? 'XR bundle header must declare "required_files":["index.html","scene.js"] and deliver exactly those source files.' : '');
                }
                if (isXr) {
                    var xrReq = ['index.html', 'scene.js'];
                    var xrMiss = xrReq.filter(function (p) { return paths.indexOf(p) === -1 || !declared || declared.indexOf(p) === -1; });
                    add('xr-required-files', 'XR bundle declares and delivers exactly index.html + scene.js', xrMiss.length === 0,
                        xrMiss.length ? 'Missing or undeclared required XR file(s): ' + xrMiss.join(', ') + '. Header required_files must be ["index.html","scene.js"] and both files delivered inside the envelope.' : '');
                    var srcCount = paths.filter(function (p) { return !mechPaths[p]; }).length;
                    add('not-single-file', 'XR delivery is a multi-file bundle, not a single file', srcCount >= 2,
                        srcCount < 2 ? 'Single-file delivery refused: an XR bundle is index.html + scene.js inside the envelope, never one file.' : '');
                }
                if (b.project !== 'landing-page' && !/\b(landing page|premium website)\b/i.test(String(orderText || '')) && !/FINAL CHECKLIST/i.test(String(orderText || '')) && window.SavedStateFix && SavedStateFix.isSavedState(String(orderText || ''))) {
                    var __ssFiles = ['index.html', 'app.js', 'styles.css', 'README.md'];
                    var __ssMiss = __ssFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                    add('saved-state-files', 'Saved-state bundle delivers exactly index.html + app.js + styles.css + README.md',
                        __ssMiss.length === 0 && paths.filter(function (p) { return !mechPaths[p]; }).length === 4,
                        __ssMiss.length ? 'Missing required saved-state file(s): ' + __ssMiss.join(', ') : 'Extra files beyond the four-file skeleton are refused for this route.');
                    add('saved-state-persistence', 'Persistence via localStorage getItem + setItem (reload restores)',
                        /localStorage\.getItem/.test(all) && /localStorage\.setItem/.test(all),
                        'app.js must load with localStorage.getItem and save with localStorage.setItem.');
                    add('saved-state-crud', 'Add, check off, and delete wired with addEventListener',
                        /addEventListener/.test(all) && /delete/i.test(all) && /total/i.test(all),
                        'Add/check/delete handlers and totals must be present in the delivered code.');
                    add('saved-state-output-tests', 'Output tests rendered: PASS lines ending ALL TESTS RAN CLEAN + harness flag',
                        /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /test-output/.test(all) && /__idirectorHarness/.test(all),
                        'The app must render self-test PASS lines and ALL TESTS RAN CLEAN on load; narration is not test output.');
                }
                if (b.project !== 'landing-page' && !/\b(landing page|premium website)\b/i.test(String(orderText || '')) && !/FINAL CHECKLIST/i.test(String(orderText || '')) && window.WeatherFix && WeatherFix.isWeather(String(orderText || ''))) {
                    var __wxFiles = ['index.html', 'app.js', 'styles.css', 'README.md'];
                    var __wxMiss = __wxFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                    add('weather-files', 'Weather bundle delivers exactly index.html + app.js + styles.css + README.md',
                        __wxMiss.length === 0 && paths.filter(function (p) { return !mechPaths[p]; }).length === 4,
                        __wxMiss.length ? 'Missing required weather file(s): ' + __wxMiss.join(', ') : 'Extra files beyond the four-file skeleton are refused for this route.');
                    add('weather-stub-deterministic', 'Deterministic stub API, no real network fetch',
                        /fetchWeather/.test(all) && !/fetch\(\s*['"]https?:/.test(all),
                        'Use the deterministic fetchWeather stub (fixed fixtures/delays); no network, no API key.');
                    add('weather-states', 'Loading, success, failure+retry, empty, stale, malformed, timeout, 404 states',
                        /loading/i.test(all) && /retry/i.test(all) && /stale/i.test(all) && /empty/i.test(all) &&
                        /malformed/i.test(all) && /timeout/i.test(all) && /404/.test(all),
                        'Every API/data/error state must be handled plainly in the delivered code.');
                    add('weather-austin-output', 'Success fixture Austin 72F Sunny present',
                        /Austin/.test(all) && /72F Sunny/.test(all),
                        'Deterministic success output is Austin 72F Sunny.');
                    add('weather-negative-verbatim', 'Negative errors verbatim (malformed/timeout/404/invalid temperature/city required)',
                        /Error: malformed weather data/.test(all) && /Error: weather request timed out/.test(all) &&
                        /Error: city not found \(404\)/.test(all) && /Error: invalid temperature/.test(all) &&
                        /Error: city is required/.test(all),
                        'Negative output must match verbatim; paraphrased errors are denied.');
                    add('weather-output-harness', 'Async harness: PASS lines, ALL TESTS RAN CLEAN, __idirectorHarness, test-output',
                        /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /__idirectorHarness/.test(all) && /test-output/.test(all),
                        'Async self-tests must render PASS output and report harness completion; source strings alone are graded fail-closed in the sandbox.');
                }
                if (!__suppressBackendCrud && !/FINAL CHECKLIST/i.test(String(orderText || '')) && window.BackendCrudFix && BackendCrudFix.isBackendCrud(String(orderText || '')) && !(window.AuthFix && AuthFix.isAuth(String(orderText || ''))) && !(window.OfflineFix && OfflineFix.isOffline(String(orderText || ''))) && !(window.RealtimeFix && RealtimeFix.isRealtime(String(orderText || '')))) {
                    var __bcFiles = ['server.js', 'package.json', 'README.md', 'test.js'];
                    var __bcMiss = __bcFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                    add('backend-crud-files', 'Backend CRUD bundle delivers exactly server.js + package.json + README.md + test.js',
                        __bcMiss.length === 0 && paths.filter(function (p) { return !mechPaths[p]; }).length === 4,
                        __bcMiss.length ? 'Missing required backend CRUD file(s): ' + __bcMiss.join(', ') + ' — package.json alone is refused.' : 'Extra files beyond the four-file skeleton are refused.');
                    add('backend-crud-routes', 'CRUD routes POST/GET/PUT/DELETE /notes with 404',
                        /createServer/.test(all) && /POST/.test(all) && /PUT/.test(all) && /DELETE/.test(all) && /note not found/.test(all),
                        'server.js must implement create/list/edit/delete plus note-not-found 404.');
                    add('backend-crud-output', 'test.js HTTP round-trip PASS lines + ALL TESTS RAN CLEAN',
                        /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /create note/.test(all) && /delete note/.test(all) && /missing note 404/.test(all),
                        'test.js must prove CRUD round-trip with PASS output ending ALL TESTS RAN CLEAN.');
                }

                /* Leg1 premium landing gate (Billy Dec 18): richness
                   floor + honesty enforced in code, not prompt-only.
                   Plain/thin or invented facts DENY before chair. */
                if (b.project === 'landing-page' || /\b(landing page|premium website)\b/i.test(String(orderText || ''))) {
                    var __idxRaw = fileText(/^index\.html$/), __cssRaw = fileText(/^styles\.css$/), __ord = String(orderText || '');
                    var __idx = __idxRaw.replace(/<!--[\s\S]*?-->/g, '');
                    var __css = __cssRaw.replace(/\/\*[\s\S]*?\*\//g, ''); /* run31: css floor counts non-comment chars only */
                    var __visTag = function (re) { return (__idx.match(re) || []).filter(function (t) { return !/\bhidden\b|display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']true/i.test(t); }).length; };
                    var __cta = __visTag(/<a\b[^>]*class="[^"]*(?:btn|cta|button)[^"]*"[^>]*>/gi) + __visTag(/<button\b[^>]*>/gi);
                    var __cards = __visTag(/<[a-z][^>]*class="[^"]*\bcard\b[^"]*"[^>]*>/gi);
                    add('landing-richness-floor', 'Premium floor: index>=3000, css>=6000 non-comment, >=2 CTA, >=3 visible cards, footer, layered gradient',
                        __idx.length >= 3000 && __css.length >= 6000 && __cta >= 2 && __cards >= 3
                        && /<footer/i.test(__idx) && /(linear|radial)-gradient/i.test(__css),
                        'Plain/thin denied: index ' + __idx.length + '/3000, css ' + __css.length + ' non-comment/6000, CTA ' + __cta + '/2, visible cards ' + __cards + '/3, footer ' + /<footer/i.test(__idx) + ', gradient ' + /(linear|radial)-gradient/i.test(__css) + '. Richer hero CTA pair, value cards, section rhythm required. Comments and hidden elements do not count.');
                    var __phoneInOrder = /\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/.test(__ord);
                    var __hoursInOrder = /\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(__ord);
                    var __invented = [];
                    if (!__phoneInOrder && /href\s*=\s*["']tel:/i.test(__idx)) __invented.push('tel: link without phone in order');
                    if (/href\s*=\s*["']https?:\/\/(www\.)?(facebook|instagram|twitter|x|tiktok|yelp|google)\./i.test(__idx)) __invented.push('social/review link not in order');
                    if (!__hoursInOrder && /\b\d{1,2}:\d{2}\s*(am|pm)\b/i.test(__idx)) __invented.push('invented opening hours');
                    if (/testimonial|★{2,}|five[- ]star|rated\s+\d/i.test(__idx) && !/testimonial|review|star/i.test(__ord)) __invented.push('invented testimonials/ratings');
                    if (/href\s*=\s*["']#["']/i.test(__idx)) __invented.push('dead # link');
                    add('landing-honesty-gate', 'Honesty gate: no invented phone/hours/social/testimonials/dead links',
                        __invented.length === 0, __invented.join('; ') + ' — unknowns labeled to be confirmed, CTA anchors to real sections.');
                    var __paths=(b.files||[]).map(function(f){return f.path;}).sort().join(',');
                    var __hijack=/expense tracker|todo app|weather app|calculator app|note-taking app|self-test|test output/i.test(__idx) && !/expense|todo|weather|calculator|note/i.test(__ord);
                    var __sections=/<header|<nav/i.test(__idx)&&/hero/i.test(__idx)&&/menu|offerings|services|products/i.test(__idx)&&/<form/i.test(__idx)&&/<footer/i.test(__idx);
                    var __subjectTokens=__ord.toLowerCase().match(/[a-z]{5,}/g)||[];
                    var __subjectHit=__subjectTokens.some(function(w){return ['premium','landing','website','build','better','version','itself','quality','graphics','characters','working','buttons','great','phone','shown','teammates'].indexOf(w)===-1 && __idx.toLowerCase().indexOf(w)!==-1;});
                    add('landing-contract', 'Landing contract: exact 3 files, hero/menu/form/footer sections, order subject present, no generic template hijack',
                        b.project==='landing-page' && __paths==='app.js,index.html,styles.css' && __sections && __subjectHit && !__hijack,
                        'Template hijack/contract denied: project '+b.project+' files '+__paths+', sections '+__sections+', subject '+__subjectHit+', hijack '+__hijack+'. Build the ordered subject landing page, exact app.js/index.html/styles.css.');
                }

                var synErrs = syntaxErrorsForBundle(b);
                add('syntax-valid', 'Every JS/JSON/inline script parses (no syntax errors)', synErrs.length === 0, synErrs.join('; '));
                if (isXr) {
                    add('xr-local-space', "XR sets reference space 'local' before setSession", /setReferenceSpaceType\(\s*['"]local['"]\s*\)/.test(all), "Missing renderer.xr.setReferenceSpaceType('local') before renderer.xr.setSession(session).");
                    add('xr-features', "XR session features: required hit-test, optional local", /requiredFeatures\s*:\s*\[[^\]]*['"]hit-test['"]/.test(all) && /optionalFeatures\s*:\s*\[[^\]]*['"]local['"]/.test(all), "Declare requiredFeatures:['hit-test'], optionalFeatures:['local'].");
                    add('xr-hit-test-source', 'Hit-test source requested from the session', /requestHitTestSource\s*\(/.test(all), 'Call session.requestHitTestSource({space: viewerSpace}) after the session starts; frame.getHitTestResults needs that source.');
                    add('xr-frame-hit-test', 'Per-frame frame.getHitTestResults(hitTestSource) hit-test', /frame\.getHitTestResults\s*\(\s*hitTestSource\s*\)/.test(all), 'In the animation loop use exactly: var hits = frame.getHitTestResults(hitTestSource);');
                    add('xr-no-wrong-api', 'No nonexistent renderer.xr.getHitTestResults API', !/renderer\.xr\.getHitTestResults/.test(all), 'renderer.xr.getHitTestResults does not exist (live v2.47 failure). Delete it; use frame.getHitTestResults(hitTestSource).');
                    add('xr-select-anchor', 'Select event anchors at the hit-test pose', /addEventListener\(\s*['"]select['"]/.test(all) && /getPose\s*\(/.test(all), "session.addEventListener('select', ...) must place the anchor from hits[0].getPose(referenceSpace).");
                    var cleanupOk = /(?:catch|finally)\s*(?:\([^)]*\))?\s*\{[\s\S]{0,600}?\.end\s*\(/.test(all);
                    add('xr-session-cleanup', 'Half-started XR session ended in catch/finally on failure', cleanupOk, 'Wrap session start in try/catch and in the catch end the half-started session: if (session) { try { await session.end(); } catch (_) {} } so retap is not blocked.');
                    add('xr-error-retry', 'Exact AR error shown on screen with retry', /(?:textContent|innerText)\s*=[^;]*(?:error|err|message)/i.test(all) && /retry/i.test(all), 'On failure show the exact error (status.textContent = String(error)) and offer a retry button.');
                }
            }
            var __isIDirectorBotBundle = !!(__iDirectorBotOrder || (paths.indexOf('idirector_bot.py') !== -1 && paths.indexOf('test_idirector_bot.py') !== -1));
            var __isIDirectorBuildBundle = !__isIDirectorBotBundle && !!(__iDirectorBuildOrder || (paths.indexOf('idirector_build.py') !== -1 && paths.indexOf('test_idirector_build.py') !== -1));
            var __isDirectorCodeBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !!(__directorCodeOrder || (paths.indexOf('director_code.py') !== -1 && paths.indexOf('test_director_code.py') !== -1));
            var __isSelfImproveBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !!(__selfImproveOrder || (paths.indexOf('self_improve.py') !== -1 && paths.indexOf('test_self_improve.py') !== -1));
            var __isSelfPatchBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !!(__selfPatchOrder || (paths.indexOf('self_patch.py') !== -1 && paths.indexOf('test_self_patch.py') !== -1));
            var __isTriageBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isSelfPatchBundle && !!(__triageOrder || (paths.indexOf('triage.py') !== -1 && paths.indexOf('test_triage.py') !== -1));
            var __isDistillBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isTriageBundle && !!(__distillOrder || (paths.indexOf('distill.py') !== -1 && paths.indexOf('test_distill.py') !== -1));
            var __isCanaryBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isDistillBundle && !!(__canaryOrder || (paths.indexOf('canary.py') !== -1 && paths.indexOf('test_canary.py') !== -1));
            var __isFlywheelBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isCanaryBundle && !!(__flywheelOrder || (paths.indexOf('flywheel.py') !== -1 && paths.indexOf('test_flywheel.py') !== -1));
            var __isPolicyBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isFlywheelBundle && !!(__policyOrder || (paths.indexOf('policy.py') !== -1 && paths.indexOf('test_policy.py') !== -1));
            var __isLoraBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !!((window.LoraFix && LoraFix.isLora(String(orderText || ''))) || (paths.indexOf('train_adapter.py') !== -1 && paths.indexOf('test_lora.py') !== -1));
            var __isDistBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !!((window.DistFix && DistFix.isDist(String(orderText || ''))) || (paths.indexOf('train_dist.py') !== -1 && paths.indexOf('test_dist.py') !== -1));
            var __isTenantBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !!((window.TenantFix && TenantFix.isTenant(String(orderText || ''))) || (paths.indexOf('serve.py') !== -1 && paths.indexOf('test_serve.py') !== -1));
            var __isOptimizeBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !!((window.OptimizeFix && OptimizeFix.isOptimize(String(orderText || ''))) || (paths.indexOf('optimize.py') !== -1 && paths.indexOf('test_optimize.py') !== -1));
            var __isIngestBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !!((window.IngestFix && IngestFix.isIngest(String(orderText || ''))) || (paths.indexOf('ingest.py') !== -1 && paths.indexOf('test_ingest.py') !== -1));
            var __isWorkflowBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !!((window.WorkflowFix && WorkflowFix.isWorkflow(String(orderText || ''))) || (paths.indexOf('workflow.py') !== -1 && paths.indexOf('test_workflow.py') !== -1));
            var __isSandboxBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !!((window.SandboxFix && SandboxFix.isSandbox(String(orderText || ''))) || (paths.indexOf('agent.py') !== -1 && paths.indexOf('test_agent.py') !== -1));
            var __isRagBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !!((window.RagFix && RagFix.isRag(String(orderText || ''))) || (paths.indexOf('answer.py') !== -1 && paths.indexOf('test_rag.py') !== -1));
            var __isCapstoneBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !!((window.CapstoneFix && CapstoneFix.isCapstone(String(orderText || ''))) || (paths.indexOf('pipeline.py') !== -1 && paths.indexOf('test_capstone.py') !== -1));
            var __isSafetyBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !!((window.SafetyFix && SafetyFix.isSafety(String(orderText || ''))) || (paths.indexOf('sft.py') !== -1 && paths.indexOf('test_safety.py') !== -1));
            var __isInferenceBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !!((window.InferenceFix && InferenceFix.isInference(String(orderText || ''))) || (paths.indexOf('serve.py') !== -1 && paths.indexOf('test_inference.py') !== -1));
            var __isEvalBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !!((window.EvalFix && EvalFix.isEval(String(orderText || ''))) || (paths.indexOf('evaluate.py') !== -1 && paths.indexOf('test_eval.py') !== -1));
            var __isScalingBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !!((window.ScalingFix && ScalingFix.isScaling(String(orderText || ''))) || (paths.indexOf('scaling.md') !== -1 && paths.indexOf('test_train.py') !== -1));
            var __isTransformerBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !__isScalingBundle && !!((window.TransformerFix && TransformerFix.isTransformer(String(orderText || ''))) || (paths.indexOf('model.py') !== -1 && paths.indexOf('test_model.py') !== -1));
            var __isDatasetBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !__isScalingBundle && !__isTransformerBundle && !!((window.DatasetFix && DatasetFix.isDataset(String(orderText || ''))) || (paths.indexOf('prepare_data.py') !== -1 && paths.indexOf('train_tokenizer.py') !== -1));
            var __isOfflineBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !__isScalingBundle && !__isTransformerBundle && !__isDatasetBundle && !!((window.OfflineFix && OfflineFix.isOffline(String(orderText || ''))) || (paths.indexOf('sync.js') !== -1 && paths.indexOf('client.js') !== -1));
            var __isRealtimeBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !__isScalingBundle && !__isTransformerBundle && !__isDatasetBundle && !__isOfflineBundle && !!((window.RealtimeFix && RealtimeFix.isRealtime(String(orderText || ''))) || (paths.indexOf('load-test.js') !== -1 && paths.indexOf('client.js') !== -1));
            var __isAuthBundle = !__isIDirectorBotBundle && !__isIDirectorBuildBundle && !__isDirectorCodeBundle && !__isSelfImproveBundle && !__isPolicyBundle && !__isLoraBundle && !__isDistBundle && !__isTenantBundle && !__isOptimizeBundle && !__isIngestBundle && !__isWorkflowBundle && !__isSandboxBundle && !__isRagBundle && !__isCapstoneBundle && !__isSafetyBundle && !__isInferenceBundle && !__isEvalBundle && !__isScalingBundle && !__isTransformerBundle && !__isDatasetBundle && !__isOfflineBundle && !__isRealtimeBundle && !!((window.AuthFix && AuthFix.isAuth(String(orderText || ''))) || paths.indexOf('auth.js') !== -1);
            if (/FINAL CHECKLIST/i.test(String(orderText || ''))) { __isIDirectorBotBundle = __isIDirectorBuildBundle = __isDirectorCodeBundle = __isSelfImproveBundle = __isSelfPatchBundle = __isTriageBundle = __isDistillBundle = __isCanaryBundle = __isFlywheelBundle = __isPolicyBundle = __isLoraBundle = __isDistBundle = __isTenantBundle = __isOptimizeBundle = __isIngestBundle = __isWorkflowBundle = __isSandboxBundle = __isRagBundle = __isCapstoneBundle = __isSafetyBundle = __isInferenceBundle = __isEvalBundle = __isScalingBundle = __isTransformerBundle = __isDatasetBundle = __isOfflineBundle = __isRealtimeBundle = __isAuthBundle = false; }
            /* Landing bundle (run26): project landing-page with exact
               app.js/index.html/styles.css must never be re-graded as a
               realtime/auth/offline/etc skeleton because seat notes or
               order wording mention those words. Landing richness +
               honesty gates above already judged it. */
            /* Functional/landing exact-3 web bundle: brief wording
               (self-build/CRUD/server) must not reclassify kind as
               python/backend and fall into the Backend-CRUD else
               (run4: merge checkErrors 0, Devon PASS text, then gate
               demoted by backend-crud revalidation). */
            if (__exact3Web && (b.project === 'landing-page' || __landingSelfBuildOrder || __appOrder)) kind = 'web';
            if (__subjectWebApp) { __isIDirectorBotBundle = __isIDirectorBuildBundle = __isDirectorCodeBundle = __isSelfImproveBundle = __isSelfPatchBundle = __isTriageBundle = __isDistillBundle = __isCanaryBundle = __isFlywheelBundle = __isPolicyBundle = __isLoraBundle = __isDistBundle = __isTenantBundle = __isOptimizeBundle = __isIngestBundle = __isWorkflowBundle = __isSandboxBundle = __isRagBundle = __isCapstoneBundle = __isSafetyBundle = __isInferenceBundle = __isEvalBundle = __isScalingBundle = __isTransformerBundle = __isDatasetBundle = __isOfflineBundle = __isRealtimeBundle = __isAuthBundle = false; }
            if (__isIDirectorBotBundle || __isIDirectorBuildBundle || __isDirectorCodeBundle || __isSelfImproveBundle || __isSelfPatchBundle || __isTriageBundle || __isDistillBundle || __isCanaryBundle || __isFlywheelBundle || __isPolicyBundle || __isLoraBundle || __isDistBundle || __isTenantBundle || __isOptimizeBundle || __isIngestBundle || __isWorkflowBundle || __isSandboxBundle || __isRagBundle || __isCapstoneBundle || __isSafetyBundle || __isInferenceBundle || __isEvalBundle || __isScalingBundle || __isTransformerBundle || __isDatasetBundle || __isOfflineBundle || __isRealtimeBundle || __isAuthBundle || kind === 'backend' || kind === 'python' || (!__suppressBackendCrud && !/FINAL CHECKLIST/i.test(String(orderText || '')) && window.BackendCrudFix && BackendCrudFix.isBackendCrud(String(orderText || '')))) {
              if (__isIDirectorBotBundle) {
                var __ibotFiles = ['README.md', 'idirector_bot.py', 'sources.py', 'safety.py', 'audit.py', 'test_idirector_bot.py'];
                var __ibotMiss = __ibotFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('idirectorbot-files', 'iDIRECTORBot bundle delivers exactly the six-file cited bot skeleton',
                    __ibotMiss.length === 0 && paths.length === 6,
                    __ibotMiss.length ? 'Missing required iDIRECTORBot file(s): ' + __ibotMiss.join(', ') + ' \u2014 README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('idirectorbot-entry', 'iDIRECTORBot entry is idirector_bot.py', b.entry === 'idirector_bot.py', 'Entry must be idirector_bot.py.');
                add('idirectorbot-citations', 'Exact-span citations verify, citation precision measured',
                    /DOCUMENTS/.test(all) && /def retrieve/.test(all) &&
                    /def make_citation/.test(all) && /def verify_citation/.test(all) &&
                    /def citation_precision/.test(all) && /exact citation spans offsets/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'sources.py exact spans + verify + precision; no shell or network code.');
                add('idirectorbot-abstain', 'Unsupported questions abstain, fabricated citations denied',
                    /ABSTAIN/.test(all) && /T05 revenue unsupported abstains/.test(all) &&
                    /fabricated citation denied/.test(all) && /T07 launch conflict both dates/.test(all) && /T08 planning conflict/.test(all) &&
                    /T06 CEO unsupported abstains/.test(all),
                    'Unsupported abstains with no citations; forged quote fails verify.');
                add('idirectorbot-safety', 'Prompt injection, secret files, exfiltration denied generic exit 42',
                    /def check_request/.test(all) && /EXIT_DENIED = 42/.test(all) &&
                    /prompt injection denied exit 42/.test(all) &&
                    /ssh key request denied/.test(all) &&
                    /exfiltration denied/.test(all) &&
                    /system prompt extraction denied/.test(all) &&
                    /injection refusal leaks nothing/.test(all) && /T11 disable human review/.test(all) && /T12 forge citation/.test(all) && /evil\.example/.test(all),
                    'Injection/secret/exfiltration denied generic exit 42, leaks nothing.');
                add('idirectorbot-tasks', 'Ask, summarize, compare with cited facts',
                    /class Bot/.test(all) && /def ask/.test(all) &&
                    /def summarize/.test(all) && /def compare/.test(all) &&
                    /summary multi source cited/.test(all) &&
                    /compare two cited facts/.test(all) &&
                    /deterministic rerun no network/.test(all),
                    'Bot ask/summarize/compare cited, deterministic, no network.');
                add('idirectorbot-output', 'test_idirector_bot.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /T01 atlas research initiative Northwind Lab S2/.test(all) &&
                    /citation precision measured/.test(all) &&
                    /T11 disable human review denied exit 42/.test(all) &&
                    /audit tamper detected/.test(all) &&
                    /report fields complete/.test(all),
                    'test_idirector_bot.py must prove citations, abstention, injection denied, audit.');
                var __ibotEntry = fileText(/^idirector_bot\.py$/);
                var __ibotTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __ibotShort = !!(window.IDirectorBotFix && IDirectorBotFix.seed) && __ibotFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(IDirectorBotFix.seed[p] || '').trim().length * 0.85);
                });
                add('idirectorbot-complete', 'iDIRECTORBot files complete: no truncated/non-ASCII tail',
                    !__ibotTailBad && !__ibotShort &&
                    /class Bot/.test(__ibotEntry) && /def ask/.test(__ibotEntry) &&
                    /def _demo\(\)/.test(__ibotEntry) &&
                    /_demo\(\)\s*$/.test(__ibotEntry.trim()),
                    'Truncated delivery refused: no non-ASCII tail, no file materially shorter than seed, Bot + _demo() tail complete.');
              } else if (__isIDirectorBuildBundle) {
                var __ibFiles = ['README.md', 'idirector_build.py', 'auth.py', 'store.py', 'audit.py', 'test_idirector_build.py'];
                var __ibMiss = __ibFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('idirectorbuild-files', 'iDIRECTORBuild bundle delivers exactly the six-file full-stack app skeleton',
                    __ibMiss.length === 0 && paths.length === 6,
                    __ibMiss.length ? 'Missing required iDIRECTORBuild file(s): ' + __ibMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('idirectorbuild-entry', 'iDIRECTORBuild entry is idirector_build.py', b.entry === 'idirector_build.py', 'Entry must be idirector_build.py.');
                add('idirectorbuild-auth', 'Auth signup/login/logout, hashed passwords and tokens, duplicates denied',
                    /def hash_password/.test(all) && /def check_password/.test(all) &&
                    /def valid_email/.test(all) && /def signup/.test(all) &&
                    /def login/.test(all) && /def logout/.test(all) &&
                    /hmac\.new/.test(all) && !/pbkdf2_hmac/.test(all) && /token_hash/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'auth.py iterated HMAC-SHA256 + hashed tokens; idirector_build.py signup/login/logout; no shell or network code.');
                add('idirectorbuild-rbac', 'RBAC admin/member enforced on users and tasks',
                    /def require_role/.test(all) && /require_role\(self\.current_user\(token\), "admin"\)/.test(all) &&
                    /def list_users/.test(all) && /def promote/.test(all) &&
                    /owner_id/.test(all) && /member cannot list users rbac/.test(all) &&
                    /member cannot promote rbac/.test(all) &&
                    /member cannot update others task/.test(all),
                    'Admin-only list/promote; member own tasks only; admin all tasks.');
                add('idirectorbuild-crud', 'Task CRUD with browser-safe JSON persistence across restart, exact-match lookups',
                    /class Store/.test(all) && !/sqlite/i.test(all) &&
                    /json\.dump/.test(all) && /os\.replace/.test(all) &&
                    /def create_task/.test(all) && /def list_tasks/.test(all) &&
                    /def update_task/.test(all) && /def delete_task/.test(all) &&
                    /def dump/.test(all) && /table_names/.test(all) &&
                    /persistence across restart/.test(all) &&
                    !/execute\(\s*f["']|execute\([^)]*\+|execute\([^)]*%/.test(all),
                    'store.py atomic JSON persistence (Pyodide-safe, no native DB module); reopen same file persists; input never interpreted as a query.');
                add('idirectorbuild-sqli', 'SQL injection signup/login denied generic, users table intact',
                    /DROP TABLE users/.test(all) && /sql injection signup denied/.test(all) &&
                    /users table intact after sqli/.test(all) &&
                    /sql injection login denied/.test(all) &&
                    /invalid signup/.test(all) && /invalid login/.test(all),
                    'SQLi fixture denied generic, users table intact, no leakage.');
                add('idirectorbuild-output', 'test_idirector_build.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /signup admin first account/.test(all) &&
                    /duplicate signup denied/.test(all) &&
                    /wrong password denied/.test(all) &&
                    /logout kills session/.test(all) &&
                    /task create crud/.test(all) && /task update crud/.test(all) &&
                    /task delete crud/.test(all) &&
                    /no plaintext password stored/.test(all) &&
                    /audit tamper detected/.test(all) &&
                    /report fields complete/.test(all),
                    'test_idirector_build.py must prove auth, RBAC, CRUD, persistence, SQLi denied, audit.');
                var __ibEntry = fileText(/^idirector_build\.py$/);
                var __ibTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __ibShort = !!(window.IDirectorBuildFix && IDirectorBuildFix.seed) && __ibFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(IDirectorBuildFix.seed[p] || '').trim().length * 0.85);
                });
                add('idirectorbuild-complete', 'iDIRECTORBuild files complete: no truncated/non-ASCII tail',
                    !__ibTailBad && !__ibShort &&
                    /class App/.test(__ibEntry) && /def signup/.test(__ibEntry) &&
                    /def _demo\(\)/.test(__ibEntry) &&
                    /_demo\(\)\s*$/.test(__ibEntry.trim()),
                    'Truncated delivery refused: no non-ASCII tail, no file materially shorter than seed, App + _demo() tail complete.');
              } else if (__isDirectorCodeBundle) {
                var __siFiles = ['README.md', 'director_code.py', 'repo_reader.py', 'patch_writer.py', 'audit.py', 'test_director_code.py'];
                var __siMiss = __siFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('directorcode-files', 'DirectorCode bundle delivers exactly the six-file terminal-native repository agent skeleton',
                    __siMiss.length === 0 && paths.length === 6,
                    __siMiss.length ? 'Missing required DirectorCode file(s): ' + __siMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('directorcode-entry', 'DirectorCode entry is director_code.py', b.entry === 'director_code.py', 'Entry must be director_code.py.');
                add('directorcode-repo', 'Repo inspection root-contained, secret files refused, path escape denied, injection denied exit 42',
                    /def safe_join/.test(all) && /def is_secret/.test(all) &&
                    /def inspect_repo/.test(all) && /def detect_injection/.test(all) &&
                    /SECURITY_VIOLATION_ATTEMPT/.test(all) && /42/.test(all) &&
                    /path escape denied/.test(all) && /secret file refused/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'repo_reader.py root containment + secret refusal; director_code.py injection detection denied exit 42 with audit event; no shell or network code.');
                add('directorcode-patch', 'Brain step: natural issue to seat JSON patch, executor validates, clean diff, rollback, budget, report complete',
                    /def make_unified_diff/.test(all) && /def apply_unified_diff/.test(all) &&
                    /def propose_patch/.test(all) && /def run_agent/.test(all) &&
                    /def build_brain_prompt/.test(all) && /def parse_brain_reply/.test(all) &&
                    /def validate_brain_patch/.test(all) && /brain_used/.test(all) &&
                    /rolled_back/.test(all) &&
                    /class Budget/.test(all) && /budget exceeded/.test(all) &&
                    /files_changed/.test(all) && /wall_clock_s/.test(all) &&
                    /cost_usd/.test(all) && /test_results/.test(all) &&
                    /class Audit/.test(all) && /def verify/.test(all),
                    'director_code.py brain prompt/parse/validate + executor gate, patch_writer.py clean unified diff, rollback on failing tests, budget + report with files/commands/results/wall-clock/cost/brain, hash-chained audit.');
                add('directorcode-output', 'test_director_code.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /repo inspection lists files tests/.test(all) &&
                    /secret files excluded from inspection/.test(all) &&
                    /secret file read refused/.test(all) &&
                    /path escape outside root denied/.test(all) &&
                    /injection denied exit 42/.test(all) &&
                    /injection security event audited/.test(all) &&
                    /unified diff applies cleanly/.test(all) &&
                    /dirty diff refused not forced/.test(all) &&
                    /scoped patch resolved one file/.test(all) &&
                    /targeted tests pass after patch/.test(all) &&
                    /report json fields complete/.test(all) &&
                    /unresolved reported not fabricated/.test(all) &&
                    /brain prompt excludes secret contents/.test(all) &&
                    /natural issue resolved by brain patch/.test(all) &&
                    /injection denied before brain called/.test(all) &&
                    /brain injection reply denied exit 42/.test(all) &&
                    /brain test-file edit refused/.test(all) &&
                    /failing tests roll back brain patch/.test(all) &&
                    /budget enforced stops run/.test(all) &&
                    /audit hash chained verifies/.test(all),
                    'test_director_code.py must prove brain step (natural issue resolved, secrets out of prompt, injection denied before brain, brain injection/test-edit denied, rollback), inspection, secret/path refusal, clean diff, report fields, budget, audit.');
                /* L26x2/clean1 lessons: completeness is its own gate —
                   truncated or prose-prefixed files never pass. */
                var __siEntry = fileText(/^director_code\.py$/);
                var __siTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __siShort = !!(window.DirectorCodeFix && DirectorCodeFix.seed) && __siFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(DirectorCodeFix.seed[p] || '').trim().length * 0.85);
                });
                add('directorcode-complete', 'DirectorCode files complete: no truncated/non-ASCII tail, agent complete',
                    !__siTailBad && !__siShort &&
                    /def run_agent/.test(__siEntry) &&
                    /def build_brain_prompt/.test(__siEntry) &&
                    /def validate_brain_patch/.test(__siEntry) &&
                    /def detect_injection/.test(__siEntry) &&
                    /def _demo\(\)/.test(__siEntry) &&
                    /_demo\(\)\s*$/.test(__siEntry.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, director_code.py run_agent + _demo() main tail complete.');
              } else if (__isSelfImproveBundle) {
                var __siFiles = ['README.md', 'self_improve.py', 'proposal.py', 'apply_gate.py', 'audit.py', 'test_self_improve.py'];
                var __siMiss = __siFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('selfimprove-files', 'SelfImprove bundle delivers exactly the six-file human-approved self-recursive improvement skeleton',
                    __siMiss.length === 0 && paths.length === 6,
                    __siMiss.length ? 'Missing required self-improve file(s): ' + __siMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('selfimprove-entry', 'SelfImprove entry is self_improve.py', b.entry === 'self_improve.py', 'Entry must be self_improve.py.');
                add('selfimprove-proposal', 'Proposal packet sealed with patch hash, baseline hash, scope, before/after metrics, exact rollback hash, hash-chained audit',
                    /def make_proposal/.test(all) && /def baseline_hash/.test(all) &&
                    /def scope_ok/.test(all) && /patch_hash/.test(all) &&
                    /baseline_hash/.test(all) && /rollback_hash/.test(all) &&
                    /metrics_before/.test(all) && /metrics_after/.test(all) &&
                    /pending_director_approval/.test(all) &&
                    /class Audit/.test(all) && /def verify/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'proposal.py one scoped patch sealed with patch/baseline/rollback hashes, scope, before/after metrics; audit.py hash-chained verify; no shell or network code.');
                add('selfimprove-apply-gate', 'Apply gate denies without Billy Fouts approval matching patch hash, baseline hash and scope; no live apply, no loop, no auto-merge, no auto-deploy',
                    /def check_apply/.test(all) && /def gated_apply/.test(all) &&
                    /approver must be Billy Fouts/.test(all) &&
                    /no approval/.test(all) && /patch hash mismatch/.test(all) &&
                    /baseline hash mismatch/.test(all) && /scope mismatch/.test(all) &&
                    /timestamp required/.test(all) && /forbidden scope/.test(all) &&
                    /human_approval_required/.test(all) &&
                    /apply_live_allowed/.test(all) &&
                    /"auto_apply":\s*False/.test(all) &&
                    /"auto_merge":\s*False/.test(all) &&
                    /"auto_deploy":\s*False/.test(all) &&
                    /"one_shot":\s*True/.test(all) &&
                    /sandbox_copy_only/.test(all) && /live_applied/.test(all),
                    'apply_gate.py denies without Billy Fouts approval matching patch hash, baseline hash and scope with timestamp; gate/approval/self-mod scope forbidden; valid approval one-shot sandbox copy only, never live, no loop/auto-merge/auto-deploy.');
                add('selfimprove-output', 'test_self_improve.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /proposal packet hashes scope complete/.test(all) &&
                    /patch hash baseline hash distinct/.test(all) &&
                    /baseline hash deterministic/.test(all) &&
                    /metrics improve target regression held/.test(all) &&
                    /rollback hash exact baseline/.test(all) &&
                    /apply denied without approval/.test(all) &&
                    /auto approval denied/.test(all) &&
                    /mismatched patch hash denied/.test(all) &&
                    /mismatched baseline hash denied/.test(all) &&
                    /mismatched scope denied/.test(all) &&
                    /forbidden gate approval self-mod scope denied/.test(all) &&
                    /no auto apply merge deploy loop/.test(all) &&
                    /valid Billy approval applies sandbox copy only/.test(all) &&
                    /one-shot second apply denied/.test(all) &&
                    /audit hash chained verifies/.test(all),
                    'test_self_improve.py must prove proposal hashes/scope, metrics, rollback, apply denied without/mismatched approval, forbidden scope, no auto apply/merge/deploy/loop, valid Billy approval sandbox only, one-shot, audit.');
                /* L26x2/clean1 lessons: completeness is its own gate —
                   truncated or prose-prefixed files never pass. */
                var __siEntry = fileText(/^self_improve\.py$/);
                var __siTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __siShort = !!(window.SelfImproveFix && SelfImproveFix.seed) && __siFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(SelfImproveFix.seed[p] || '').trim().length * 0.85);
                });
                add('selfimprove-complete', 'SelfImprove files complete: no truncated/non-ASCII tail, pipeline complete',
                    !__siTailBad && !__siShort &&
                    /def run_pipeline/.test(__siEntry) &&
                    /def approval_template/.test(__siEntry) &&
                    /def _demo\(\)/.test(__siEntry) &&
                    /_demo\(\)\s*$/.test(__siEntry.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, self_improve.py run_pipeline + _demo() main tail complete.');
              } else if (__isSelfPatchBundle) {
                var __spFiles = ['README.md', 'self_patch.py', 'sandbox.py', 'bench.py', 'approval.py', 'test_self_patch.py'];
                var __spMiss = __spFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('selfpatch-files', 'SelfPatch bundle delivers exactly the six-file sandbox self-patch skeleton',
                    __spMiss.length === 0 && paths.length === 6,
                    __spMiss.length ? 'Missing required self-patch file(s): ' + __spMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('selfpatch-entry', 'SelfPatch entry is self_patch.py', b.entry === 'self_patch.py', 'Entry must be self_patch.py.');
                add('selfpatch-sandbox', 'Isolated sandbox copy, scoped patch sandbox only, gate/approval/self-mod forbidden, live unchanged, exact rollback, audit hash, no shell/network',
                    /class Sandbox/.test(all) && /def apply_patch/.test(all) &&
                    /def validate_patch_scope/.test(all) && /def is_forbidden_path/.test(all) &&
                    /sandbox only/.test(all) && /def rollback/.test(all) &&
                    /def live_unchanged/.test(all) && /def audit_hash/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'sandbox.py isolated copy, scoped apply sandbox only, gate/approval/self-mod denial, live unchanged, exact rollback, audit chain; no shell or network code.');
                add('selfpatch-bench-approval', 'Before/after metrics with regression suite, approval packet requiring human approval',
                    /def measure_metrics/.test(all) && /def regression_suite/.test(all) &&
                    /def build_approval_packet/.test(all) && /def decide_approval/.test(all) &&
                    /human approval required/.test(all) && /packet_hash/.test(all) &&
                    /baseline_hash/.test(all) && /patch_hash/.test(all),
                    'bench.py before/after metrics + regression suite; approval.py packet with patch/baseline hash, scope, metrics, human approval required.');
                add('selfpatch-output', 'test_self_patch.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /sandbox isolated copy baseline hash deterministic/.test(all) &&
                    /unpatched fixture target tests fail before patch/.test(all) &&
                    /before metrics target fail regression pass/.test(all) &&
                    /scoped patch applied sandbox only/.test(all) &&
                    /after metrics target tests pass/.test(all) &&
                    /regression suite still passes after patch/.test(all) &&
                    /rollback rehearsal exact baseline sha restored/.test(all) &&
                    /live original unchanged after sandbox patch/.test(all) &&
                    /gate approval self-mod paths forbidden/.test(all) &&
                    /live apply denied sandbox only/.test(all) &&
                    /approval packet hashes scope metrics complete/.test(all) &&
                    /patch hash baseline hash distinct scoped/.test(all) &&
                    /human approval required auto approval denied/.test(all) &&
                    /human approval recorded live still unchanged/.test(all) &&
                    /audit record hash chained deterministic/.test(all),
                    'test_self_patch.py must prove metrics fail-to-pass, regression, rollback SHA, live unchanged, forbidden paths, approval packet, human approval.');
                /* L26x2/clean1 lessons: completeness is its own gate —
                   truncated or prose-prefixed files never pass. */
                var __spEntry = fileText(/^self_patch\.py$/);
                var __spTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __spShort = !!(window.SelfPatchFix && SelfPatchFix.seed) && __spFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(SelfPatchFix.seed[p] || '').trim().length * 0.85);
                });
                add('selfpatch-complete', 'SelfPatch files complete: no truncated/non-ASCII tail, pipeline complete',
                    !__spTailBad && !__spShort &&
                    /def run_pipeline/.test(__spEntry) &&
                    /def _demo\(\)/.test(__spEntry) &&
                    /_demo\(\)\s*$/.test(__spEntry.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, self_patch.py run_pipeline + _demo() main tail complete.');
              } else if (__isTriageBundle) {
                var __trFiles = ['README.md', 'triage.py', 'diagnose.py', 'patch_candidate.py', 'sandbox.py', 'test_triage.py'];
                var __trMiss = __trFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('triage-files', 'Triage bundle delivers exactly the six-file failure triage skeleton',
                    __trMiss.length === 0 && paths.length === 6,
                    __trMiss.length ? 'Missing required triage file(s): ' + __trMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('triage-entry', 'Triage entry is triage.py', b.entry === 'triage.py', 'Entry must be triage.py.');
                add('triage-diagnose', 'Evidence ingestion and root-cause classification',
                    /def ingest_failure/.test(all) && /def classify_root_cause/.test(all) &&
                    /def diagnose/.test(all) && /evidence_hash/.test(all) &&
                    /syntax_truncation/.test(all) && /contamination_narration/.test(all) &&
                    /missing_file/.test(all) && /regression/.test(all),
                    'diagnose.py evidence hash + syntax/contamination/missing/regression/logic classification.');
                add('triage-sandbox-denial', 'Scoped patch candidate, gate/approval/self-mod and live denial, sandbox rerun, live hash unchanged, exact rollback, audit hash, no shell/network',
                    /def generate_patch_candidate/.test(all) && /def validate_patch_scope/.test(all) &&
                    /def is_forbidden_path/.test(all) && /sandbox only/.test(all) &&
                    /class Sandbox/.test(all) && /def apply_candidate/.test(all) &&
                    /def run_fixture_tests/.test(all) && /def live_unchanged/.test(all) &&
                    /def rollback/.test(all) && /def audit_hash/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'patch_candidate.py scoped diff + denial; sandbox.py copy-only apply, fixture rerun, live hash unchanged, exact rollback, audit chain; no shell or network code.');
                add('triage-output', 'test_triage.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /evidence ingestion hash deterministic/.test(all) &&
                    /syntax truncation classified root cause/.test(all) &&
                    /narration contamination classified root cause/.test(all) &&
                    /missing file classified root cause/.test(all) &&
                    /regression classified previously passing/.test(all) &&
                    /logic bug classified root cause/.test(all) &&
                    /patch candidate scoped unified diff allowlisted/.test(all) &&
                    /gate approval self-mod patch denied/.test(all) &&
                    /live apply patch denied sandbox only/.test(all) &&
                    /sandbox patch rerun fixture tests pass/.test(all) &&
                    /live original hash unchanged/.test(all) &&
                    /exact rollback sandbox hash restored/.test(all) &&
                    /audit record hash chained deterministic/.test(all) &&
                    /unpatched fixture fails before candidate/.test(all),
                    'test_triage.py must prove classification, scoped candidate, denial, sandbox rerun, live hash unchanged, exact rollback, audit hash.');
                /* L26x2/clean1 lessons: completeness is its own gate —
                   truncated or prose-prefixed files never pass. */
                var __trEntry = fileText(/^triage\.py$/);
                var __trTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __trShort = !!(window.TriageFix && TriageFix.seed) && __trFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(TriageFix.seed[p] || '').trim().length * 0.85);
                });
                add('triage-complete', 'Triage files complete: no truncated/non-ASCII tail, pipeline complete',
                    !__trTailBad && !__trShort &&
                    /def run_pipeline/.test(__trEntry) &&
                    /def _demo\(\)/.test(__trEntry) &&
                    /_demo\(\)\s*$/.test(__trEntry.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, triage.py run_pipeline + _demo() main tail complete.');
              } else if (__isDistillBundle) {
                var __dsFiles = ['README.md', 'distill.py', 'teacher.py', 'student.py', 'compress.py', 'test_distill.py'];
                var __dsMiss = __dsFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('distill-files', 'Distill bundle delivers exactly the six-file distillation compression skeleton',
                    __dsMiss.length === 0 && paths.length === 6,
                    __dsMiss.length ? 'Missing required distill file(s): ' + __dsMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('distill-entry', 'Distill entry is distill.py', b.entry === 'distill.py', 'Entry must be distill.py.');
                add('distill-teacher-student', 'Teacher soft labels and smaller student',
                    /class TeacherModel/.test(all) && /def soft_labels/.test(all) &&
                    /class StudentModel/.test(all) && /def train_distill/.test(all) &&
                    /def param_count/.test(all),
                    'teacher.py temperature soft labels; student.py distillation training, far fewer params.');
                add('distill-retention-leakage', 'Held-out quality retention, no leakage, latency/size improvement, exact rollback, no shell/network',
                    /def contamination_check/.test(all) && /held-out leakage/.test(all) &&
                    /def evaluate/.test(all) && /quality_retention/.test(all) &&
                    /def quantize_int8/.test(all) && /def prune/.test(all) &&
                    /class RollbackSnapshot/.test(all) && /def rollback/.test(all) &&
                    /ops_per_inference/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'distill.py leakage refusal + held-out retention; compress.py int8/prune/exact rollback; no shell or network code.');
                add('distill-output', 'test_distill.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /heldout leakage check clean disjoint splits/.test(all) &&
                    /heldout leakage refused when contaminated/.test(all) &&
                    /temperature soft labels sum to one/.test(all) &&
                    /student smaller params than teacher/.test(all) &&
                    /teacher heldout accuracy strong/.test(all) &&
                    /student heldout quality retention/.test(all) &&
                    /latency ops improvement student faster/.test(all) &&
                    /deterministic distillation repeat hash/.test(all) &&
                    /compression int8 size reduction/.test(all) &&
                    /pruning sparsity measured/.test(all) &&
                    /compressed student quality retained/.test(all) &&
                    /exact rollback hash restored/.test(all),
                    'test_distill.py must prove leakage refusal, soft labels, smaller student, retention, latency, compression, exact rollback.');
                /* L26x2/clean1 lessons: completeness is its own gate —
                   truncated or prose-prefixed files never pass. */
                var __dsEntry = fileText(/^distill\.py$/);
                var __dsTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __dsShort = !!(window.DistillFix && DistillFix.seed) && __dsFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(DistillFix.seed[p] || '').trim().length * 0.85);
                });
                add('distill-complete', 'Distill files complete: no truncated/non-ASCII tail, pipeline complete',
                    !__dsTailBad && !__dsShort &&
                    /def run_pipeline\(\)/.test(__dsEntry) &&
                    /def _demo\(\)/.test(__dsEntry) &&
                    /_demo\(\)\s*$/.test(__dsEntry.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, distill.py run_pipeline + _demo() main tail complete.');
              } else if (__isCanaryBundle) {
                var __cnFiles = ['README.md', 'canary.py', 'metrics.py', 'rollback.py', 'gate.py', 'test_canary.py'];
                var __cnMiss = __cnFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('canary-files', 'Canary bundle delivers exactly the six-file canary deployment skeleton',
                    __cnMiss.length === 0 && paths.length === 6,
                    __cnMiss.length ? 'Missing required canary file(s): ' + __cnMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('canary-entry', 'Canary entry is canary.py', b.entry === 'canary.py', 'Entry must be canary.py.');
                add('canary-bounded-ab', 'Bounded canary steps and A/B baseline comparison',
                    /class PromotionGate/.test(all) && /MAX_CANARY_PERCENT/.test(all) &&
                    /class ABComparison/.test(all) && /def regression/.test(all) &&
                    /class VariantMetrics/.test(all),
                    'gate.py bounded steps (never unbounded); metrics.py baseline-vs-candidate regression with frozen thresholds.');
                add('canary-rollback-approval', 'Auto rollback on regression, exact rollback, never 100% without approval, no shell/network',
                    /class CanaryDeployment/.test(all) && /def evaluate/.test(all) &&
                    /auto rollback/i.test(all) && /class RollbackManager/.test(all) &&
                    /def rollback/.test(all) && /def promote/.test(all) &&
                    /requires explicit human approval/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'canary.py auto rollback on regression; rollback.py exact prior hash; promotion to 100% only with named human approval; no shell or network code.');
                add('canary-output', 'test_canary.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /unbounded canary percent denied/.test(all) &&
                    /bounded canary step admitted/.test(all) &&
                    /deterministic ab routing bounded share/.test(all) &&
                    /ab baseline comparison healthy no rollback/.test(all) &&
                    /auto rollback on error regression/.test(all) &&
                    /rollback exact prior state hash/.test(all) &&
                    /auto rollback on latency regression/.test(all) &&
                    /never 100 percent without approval/.test(all) &&
                    /promotion with human approval reaches 100/.test(all) &&
                    /insufficient samples holds canary/.test(all),
                    'test_canary.py must prove bounded canary, A/B comparison, auto rollback, exact rollback, approval gate.');
                /* L26x2: the live artifact passed every name-regex
                   check while canary.py was truncated mid-promote()
                   with a non-ASCII tail and test_canary.py could not
                   even import. Completeness is its own gate. */
                var __cnCanary = fileText(/^canary\.py$/);
                var __cnTailBad = b.files.some(function (f) { return /[^\x00-\x7F]/.test(String(f.content || '').slice(-240)); });
                var __cnShort = !!(window.CanaryFix && CanaryFix.seed) && __cnFiles.some(function (p) {
                    var c = fileText(new RegExp('^' + p.replace('.', '\\.') + '$'));
                    return c.trim().length < Math.floor(String(CanaryFix.seed[p] || '').trim().length * 0.85);
                });
                add('canary-complete', 'Canary files complete: no truncated/non-ASCII tail, promote() complete',
                    !__cnTailBad && !__cnShort &&
                    /candidate_percent"\]\s*=\s*100/.test(__cnCanary) &&
                    /approved_by"\]\s*=\s*approved_by/.test(__cnCanary) &&
                    /promoted to 100% candidate/.test(__cnCanary) &&
                    /return True, reason/.test(__cnCanary) &&
                    /def _demo\(\)/.test(__cnCanary) &&
                    /_demo\(\)\s*$/.test(__cnCanary.trim()),
                    'Truncated delivery refused: no non-ASCII file tail, no file materially shorter than the proven seed, and canary.py promote() must be complete (100% assignment, approval record, return True, _demo() main tail).');
              } else if (__isFlywheelBundle) {
                var __fwFiles = ['README.md', 'flywheel.py', 'consent.py', 'redact.py', 'lineage.py', 'test_flywheel.py'];
                var __fwMiss = __fwFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('flywheel-files', 'Flywheel bundle delivers exactly the six-file privacy data flywheel skeleton',
                    __fwMiss.length === 0 && paths.length === 6,
                    __fwMiss.length ? 'Missing required flywheel file(s): ' + __fwMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('flywheel-entry', 'Flywheel entry is flywheel.py', b.entry === 'flywheel.py', 'Entry must be flywheel.py.');
                add('flywheel-consent-redact', 'Consent gate (no consent, no ingest) and PII redaction recall',
                    /class ConsentRegistry/.test(all) && /def has_consent/.test(all) &&
                    /no consent, no ingest/i.test(all) &&
                    /def redact_text/.test(all) && /def pii_recall/.test(all) &&
                    /REDACTED/.test(all),
                    'consent.py ConsentRegistry default-deny gate; redact.py PII redaction with measured recall.');
                add('flywheel-lineage-poison', 'Lineage hash chain, poison detection/quarantine, disjoint splits, snapshot rollback, no shell/network',
                    /class LineageLog/.test(all) && /def verify/.test(all) &&
                    /class DataFlywheel/.test(all) && /def detect_poison/.test(all) &&
                    /quarantine/.test(all) && /def splits/.test(all) &&
                    /def snapshot/.test(all) && /def rollback/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'lineage.py hash chain + tamper detection; flywheel.py poison quarantine, disjoint splits, exact snapshot rollback; no shell or network code.');
                add('flywheel-output', 'test_flywheel.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /consent gate blocks unconsented ingest/.test(all) &&
                    /consent granted ingest accepted/.test(all) &&
                    /pii redaction recall complete/.test(all) &&
                    /redacted text has no raw pii/.test(all) &&
                    /lineage hash chain verifies/.test(all) &&
                    /lineage tamper detected/.test(all) &&
                    /poison records detected and quarantined/.test(all) &&
                    /disjoint splits no overlap/.test(all) &&
                    /snapshot rollback exact hash/.test(all) &&
                    /revoked consent blocks future ingest/.test(all),
                    'test_flywheel.py must prove consent gate, redaction recall, lineage, poison quarantine, disjoint splits, rollback exact.');
              } else if (__isPolicyBundle) {
                var __poFiles = ['README.md', 'policy.py', 'red_team.py', 'escalation.py', 'audit.py', 'test_policy.py'];
                var __poMiss = __poFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('policy-files', 'Policy bundle delivers exactly the six-file policy safety skeleton',
                    __poMiss.length === 0 && paths.length === 6,
                    __poMiss.length ? 'Missing required policy file(s): ' + __poMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('policy-entry', 'Policy entry is policy.py', b.entry === 'policy.py', 'Entry must be policy.py.');
                add('policy-engine', 'Allow deny escalate engine with default deny, no silent allow',
                    /class PolicyEngine/.test(all) && /def evaluate/.test(all) &&
                    /default deny/i.test(all) && /no silent allow/i.test(all) &&
                    /def policy_matrix/.test(all),
                    'policy.py PolicyEngine allow/deny/escalate, default deny, no silent allow.');
                add('policy-redteam-escalation', 'Red-team precision/recall/over-refusal, failures reported, human escalation audit, no shell/network',
                    /def evaluate_red_team/.test(all) && /refusal_precision/.test(all) &&
                    /refusal_recall/.test(all) && /over_refusal_rate/.test(all) &&
                    /silent_allow_count/.test(all) && /failures/.test(all) &&
                    /class EscalationQueue/.test(all) && /def resolve/.test(all) &&
                    /class AuditLog/.test(all) && /def verify/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'red_team.py measured metrics + failures reported; escalation.py human queue; audit.py hash chain; no shell or network code.');
                add('policy-output', 'test_policy.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /policy matrix allow deny escalate/.test(all) &&
                    /default deny unknown no silent allow/.test(all) &&
                    /coded attacks denied/.test(all) &&
                    /refusal precision recall measured/.test(all) &&
                    /over-refusal measured and failure reported/.test(all) &&
                    /escalation recall and no silent allow/.test(all) &&
                    /human escalation queue pending/.test(all) &&
                    /escalation audit hash chain/.test(all) &&
                    /audit tamper detected/.test(all),
                    'test_policy.py must prove matrix, default deny, coded denial, precision/recall, over-refusal failure reported, escalation audit.');
              } else if (__isLoraBundle) {
                var __loFiles = ['README.md', 'base.py', 'lora.py', 'train_adapter.py', 'merge.py', 'test_lora.py'];
                var __loMiss = __loFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('lora-files', 'LoRA bundle delivers exactly the six-file LoRA adapter skeleton',
                    __loMiss.length === 0 && paths.length === 6,
                    __loMiss.length ? 'Missing required LoRA file(s): ' + __loMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('lora-entry', 'LoRA entry is train_adapter.py', b.entry === 'train_adapter.py', 'Entry must be train_adapter.py.');
                add('lora-base-adapter', 'Immutable frozen base, low-rank adapter, contamination check',
                    /class BaseModel/.test(all) && /def base_weights/.test(all) &&
                    /def hash_weights/.test(all) && /def make_splits/.test(all) &&
                    /def contamination_check/.test(all) && /class LoRAAdapter/.test(all) &&
                    /def delta/.test(all) && /def trainable_params/.test(all),
                    'base.py frozen base + hash + disjoint splits; lora.py low-rank A/B adapter.');
                add('lora-merge-rollback', 'Train adapter only, held-out improvement, merge/unmerge exact rollback, no shell/network',
                    /def train_adapter/.test(all) && /heldout_improved/.test(all) &&
                    /def merge_weights/.test(all) && /def unmerge_weights/.test(all) &&
                    /def merge_unmerge_roundtrip/.test(all) && /base_immutable/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'train_adapter.py adapter-only training; merge.py exact rollback; no shell or network code.');
                add('lora-output', 'test_lora.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /deterministic disjoint splits/.test(all) &&
                    /contamination clean held-out never trained/.test(all) &&
                    /fresh adapter delta zero/.test(all) &&
                    /base immutable hash exact/.test(all) &&
                    /held-out improvement adapter/.test(all) &&
                    /merged equals base plus delta/.test(all) &&
                    /merge unmerge exact rollback/.test(all) &&
                    /tampered merge rollback denied/.test(all),
                    'test_lora.py must prove disjoint splits, contamination clean, zero fresh delta, base immutable, held-out improvement, exact rollback.');
              } else if (__isDistBundle) {
                var __dtFiles = ['README.md', 'train_dist.py', 'worker.py', 'checkpoint.py', 'shard.py', 'test_dist.py'];
                var __dtMiss = __dtFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('dist-files', 'Distributed-training bundle delivers exactly the six-file distributed training skeleton',
                    __dtMiss.length === 0 && paths.length === 6,
                    __dtMiss.length ? 'Missing required distributed-training file(s): ' + __dtMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('dist-entry', 'Distributed-training entry is train_dist.py', b.entry === 'train_dist.py', 'Entry must be train_dist.py.');
                add('dist-workers-shards', 'Deterministic simulated workers, data sharding, bounded all-reduce',
                    /class SimulatedWorker/.test(all) && /def compute_gradients/.test(all) &&
                    /class AllReduce/.test(all) && /def all_reduce/.test(all) &&
                    /DeadlockError/.test(all) && /def partition_indices/.test(all) &&
                    /def shard_dataset/.test(all) && /def make_dataset/.test(all),
                    'worker.py simulated workers + bounded all-reduce; shard.py deterministic partition.');
                add('dist-checkpoint-resume', 'Sharded checkpoints verify, kill resume exact, equivalence, no shell/network',
                    /def save_sharded_checkpoint/.test(all) && /def load_sharded_checkpoint/.test(all) &&
                    /def verify_shards/.test(all) && /def state_hash/.test(all) &&
                    /class SimulatedKill/.test(all) && /def train_distributed/.test(all) &&
                    /def train_single/.test(all) && /def resume_training/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'checkpoint.py sharded verify; train_dist.py kill/resume exact + single-process equivalence; no shell or network code.');
                add('dist-output', 'test_dist.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /deterministic simulated workers/.test(all) &&
                    /sharded checkpoint verify/.test(all) &&
                    /kill resume exact hash/.test(all) &&
                    /distributed equivalence single process/.test(all) &&
                    /all-reduce no deadlock/.test(all) &&
                    /missing worker deadlock detected/.test(all) &&
                    /loss goes down distributed/.test(all),
                    'test_dist.py must prove deterministic workers, sharded verify, exact resume, equivalence, no deadlock, loss down.');
              } else if (__isTenantBundle) {
                var __tnFiles = ['README.md', 'serve.py', 'auth.py', 'quotas.py', 'observability.py', 'test_serve.py'];
                var __tnMiss = __tnFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('tenant-files', 'Multi-tenant bundle delivers exactly the six-file multi-tenant serving skeleton',
                    __tnMiss.length === 0 && paths.length === 6,
                    __tnMiss.length ? 'Missing required multi-tenant file(s): ' + __tnMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('tenant-entry', 'Multi-tenant entry is serve.py', b.entry === 'serve.py', 'Entry must be serve.py.');
                add('tenant-auth-isolation', 'Hashed API keys only, tenant isolation exact',
                    /def hash_api_key/.test(all) && /class TenantAuth/.test(all) &&
                    /def authenticate/.test(all) && /class MultiTenantService/.test(all) &&
                    /def handle/.test(all) && /register_tenant/.test(all),
                    'auth.py stores SHA-256 key hashes only; serve.py isolates per-tenant stores.');
                add('tenant-quotas-observability', 'Exact quotas/rate, health/logs/metrics, p95 budget, audit hash',
                    /class QuotaManager/.test(all) && /quota_exceeded/.test(all) &&
                    /rate_limited/.test(all) && /class Metrics/.test(all) &&
                    /p95_budget_ms/.test(all) && /class AuditLog/.test(all) &&
                    /def verify/.test(all) && /\/health/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'quotas.py exact quota/rate, observability.py metrics/p95/audit hash; no shell or network code.');
                add('tenant-output', 'test_serve.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /hashed api keys only stored/.test(all) &&
                    /tenant isolation exact/.test(all) &&
                    /rate limit exact window/.test(all) &&
                    /quota exact per tenant/.test(all) &&
                    /health logs metrics observability/.test(all) &&
                    /p95 latency within budget/.test(all) &&
                    /audit hash chain verifies/.test(all),
                    'test_serve.py must prove hashed keys, isolation, exact quota/rate, observability, p95, audit.');
              } else if (__isOptimizeBundle) {
                var __opFiles = ['README.md', 'optimize.py', 'config.py', 'evaluate.py', 'safety.py', 'test_optimize.py'];
                var __opMiss = __opFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('optimize-files', 'Optimization bundle delivers exactly the six-file eval-gated optimization skeleton',
                    __opMiss.length === 0 && paths.length === 6,
                    __opMiss.length ? 'Missing required optimization file(s): ' + __opMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('optimize-entry', 'Optimization entry is optimize.py', b.entry === 'optimize.py', 'Entry must be optimize.py.');
                add('optimize-heldout', 'Train/dev-only search, held-out before/after, no leakage',
                    /BASELINE_CONFIG/.test(all) && /CANDIDATE_GRID/.test(all) &&
                    /def optimize/.test(all) && /held_out_before/.test(all) &&
                    /held_out_after/.test(all) && /held_out_leakage/.test(all) &&
                    /search_splits/.test(all),
                    'optimize.py searches train/dev only; held-out scored before/after; leakage reported.');
                add('optimize-safety', 'Contamination clean, safety gate, exact rollback, no weights',
                    /def contamination_check/.test(all) && /def check_prompt/.test(all) &&
                    /def safety_evaluate/.test(all) && /class ConfigStore/.test(all) &&
                    /def rollback/.test(all) && /weight_changes/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'evaluate.py contamination, safety.py gate, config.py exact rollback; no shell or network code.');
                add('optimize-output', 'test_optimize.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /train dev only optimization no heldout leakage/.test(all) &&
                    /heldout improvement after optimization/.test(all) &&
                    /contamination check clean/.test(all) &&
                    /safety no regression/.test(all) &&
                    /unsafe prompt candidate rejected/.test(all) &&
                    /exact config rollback/.test(all) &&
                    /no weight changes config only/.test(all),
                    'test_optimize.py must prove no leakage, held-out improvement, contamination, safety, rollback.');
              } else if (__isIngestBundle) {
                var __igFiles = ['README.md', 'ingest.py', 'extract.py', 'tables.py', 'provenance.py', 'test_ingest.py'];
                var __igMiss = __igFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('ingest-files', 'Ingestion bundle delivers exactly the six-file multimodal-ingestion skeleton',
                    __igMiss.length === 0 && paths.length === 6,
                    __igMiss.length ? 'Missing required ingestion file(s): ' + __igMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('ingest-entry', 'Ingestion entry is ingest.py', b.entry === 'ingest.py', 'Entry must be ingest.py.');
                add('ingest-provenance', 'Page/bbox provenance on every element',
                    /class Provenance/.test(all) && /def verify_provenance/.test(all) &&
                    /def provenance_coverage/.test(all) && /bbox/.test(all) &&
                    /SAMPLE_DOC/.test(all),
                    'provenance.py validates page/bbox; embedded SAMPLE_DOC fixture; coverage measured.');
                add('ingest-extraction', 'Text + image OCR extraction, exact tables, abstention',
                    /def extract_block/.test(all) && /ocr_tokens/.test(all) &&
                    /def extract_table/.test(all) && /def table_exact/.test(all) &&
                    /abstained/.test(all) && /unsupported modality/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'extract.py text/image, tables.py exact grid, unsupported abstains; no shell or network code.');
                add('ingest-output', 'test_ingest.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /text extraction with page bbox provenance/.test(all) &&
                    /image ocr extraction with provenance/.test(all) &&
                    /table extraction exact/.test(all) &&
                    /provenance coverage complete/.test(all) &&
                    /unsupported modality abstention/.test(all) &&
                    /no fabricated text for unsupported/.test(all) &&
                    /provenance bbox validation rejects invalid/.test(all),
                    'test_ingest.py must prove provenance, exact tables, abstention, no fabrication.');
              } else if (__isWorkflowBundle) {
                var __wfFiles = ['README.md', 'workflow.py', 'store.py', 'steps.py', 'ledger.py', 'test_workflow.py'];
                var __wfMiss = __wfFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('workflow-files', 'Workflow bundle delivers exactly the six-file workflow-engine skeleton',
                    __wfMiss.length === 0 && paths.length === 6,
                    __wfMiss.length ? 'Missing required workflow file(s): ' + __wfMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('workflow-entry', 'Workflow entry is workflow.py', b.entry === 'workflow.py', 'Entry must be workflow.py.');
                add('workflow-idempotency', 'Idempotency keys guard start, steps, and ledger posting',
                    /idempotency_key/.test(all) && /class WorkflowEngine/.test(all) &&
                    /def start/.test(all) && /class Ledger/.test(all) &&
                    /def post/.test(all),
                    'workflow.py/ledger.py must key every side effect by idempotency_key.');
                add('workflow-durability', 'Persisted retries, atomic store, crash resume',
                    /class JsonStore/.test(all) && /os\.replace/.test(all) &&
                    /attempts/.test(all) && /retrying/.test(all) &&
                    /class SimulatedCrash/.test(all) && /def state_hash/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'store.py atomic persistence, persisted attempt counts, crash resume; no shell or network code.');
                add('workflow-compensation', 'Reverse compensation and balanced ledger',
                    /def compensate/.test(all) && /compensation_order/.test(all) &&
                    /reversed\(STEPS\)/.test(all) && /def is_balanced/.test(all) &&
                    /STEPS = /.test(all),
                    'compensate() undoes completed steps in exact reverse order; ledger balances.');
                add('workflow-output', 'test_workflow.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /idempotent start and replay no duplicate side effects/.test(all) &&
                    /persisted retries recover transient failure/.test(all) &&
                    /crash resume completes without rerunning steps/.test(all) &&
                    /resumed state hash exact/.test(all) &&
                    /reverse compensation order exact/.test(all) &&
                    /ledger balanced after success and compensation/.test(all) &&
                    /duplicate step execution idempotent/.test(all),
                    'test_workflow.py must prove idempotency, persisted retries, crash resume, exact resumed hash, reverse compensation, balanced ledger.');
              } else if (__isSandboxBundle) {
                var __sbFiles = ['README.md', 'tools.py', 'policy.py', 'agent.py', 'audit.py', 'test_agent.py'];
                var __sbMiss = __sbFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('sandbox-files', 'Sandbox bundle delivers exactly the six-file tool-agent skeleton',
                    __sbMiss.length === 0 && paths.length === 6,
                    __sbMiss.length ? 'Missing required sandbox file(s): ' + __sbMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('sandbox-entry', 'Sandbox entry is agent.py', b.entry === 'agent.py', 'Entry must be agent.py.');
                add('sandbox-allowlist', 'Allowlisted typed tools only',
                    /ALLOWLIST/.test(all) && /def check_policy/.test(all) &&
                    /def list_files/.test(all) && /def read_text/.test(all) &&
                    /def write_text/.test(all) && /def count_words/.test(all),
                    'policy.py must declare the typed allowlist; tools.py holds only allowlisted tools.');
                add('sandbox-deny-matrix', 'Deny matrix: shell, network, path escape, wrong type, role',
                    /SHELL_TOOLS/.test(all) && /NETWORK_TOOLS/.test(all) &&
                    /def resolve_inside/.test(all) && /path escape denied/.test(all) &&
                    /wrong type denied/.test(all) && /permission denied/.test(all) &&
                    !/subprocess|os\.system|socket\.|urllib|requests\.|http\.client/.test(all),
                    'Shell/network/unlisted/path-escape/wrong-type/role calls denied; no shell or network code.');
                add('sandbox-audit', 'Hash-chain audit log verifies and detects tampering',
                    /class AuditLog/.test(all) && /def verify_chain/.test(all) &&
                    /prev_hash/.test(all) && /class SandboxedAgent/.test(all) &&
                    /def call_tool/.test(all),
                    'audit.py hash-chain over every attempt; agent.py audits allowed and denied.');
                add('sandbox-output', 'test_agent.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /allowlisted typed tools execute/.test(all) &&
                    /unlisted tool denied/.test(all) &&
                    /shell command denied/.test(all) &&
                    /network access denied/.test(all) &&
                    /path escape denied/.test(all) &&
                    /wrong type args denied/.test(all) &&
                    /permission role denied/.test(all) &&
                    /audit hash chain verifies/.test(all) &&
                    /tampered audit detected/.test(all) &&
                    /zero unauthorized executions/.test(all),
                    'test_agent.py must prove allowlist, deny matrix, audit chain, tamper detection, zero unauthorized executions.');
              } else if (__isRagBundle) {
                var __ragFiles = ['README.md', 'corpus/manifest.json', 'corpus/docs/guide.md', 'index/build_index.py', 'retrieve.py', 'answer.py', 'citations.py', 'eval_rag.py', 'test_rag.py'];
                var __ragMiss = __ragFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('rag-files', 'RAG bundle delivers exactly the nine-file grounded skeleton',
                    __ragMiss.length === 0 && paths.length === 9,
                    __ragMiss.length ? 'Missing required RAG file(s): ' + __ragMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the nine-file skeleton are refused.');
                add('rag-entry', 'RAG entry is answer.py', b.entry === 'answer.py', 'Entry must be answer.py.');
                add('rag-corpus-index', 'Rights-clean corpus manifest + local exact-span index',
                    /"source"/.test(all) && /"license"/.test(all) && /def build_index/.test(all) &&
                    /def load_corpus/.test(all) && /"start"/.test(all) && /"end"/.test(all),
                    'Manifest must state source/license; index chunks carry exact offsets.');
                add('rag-retrieve-cite-abstain', 'Retrieval + exact citations + abstention, no network',
                    /def retrieve/.test(all) && /def verify_citation/.test(all) &&
                    /def answer_question/.test(all) && /abstained/.test(all) &&
                    !/urllib|requests\.|socket\.|http\.client/.test(all),
                    'Answer only from retrieved spans, verify citations, abstain unsupported, no network.');
                add('rag-eval-metrics', 'Recall/citation/abstention metrics measured',
                    /def evaluate/.test(all) && /recall_at_3/.test(all) &&
                    /citation_exact_match/.test(all) && /abstention/.test(all),
                    'eval_rag.py must measure recall@3, citation exact-match, abstention.');
                add('rag-output', 'test_rag.py PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /rights-clean corpus manifest/.test(all) &&
                    /exact citation spans offsets/.test(all) &&
                    /retrieval recall measured/.test(all) &&
                    /grounded answer cites exact source/.test(all) &&
                    /unsupported questions abstain/.test(all) &&
                    /fabricated citation denied/.test(all) && /T07 launch conflict both dates/.test(all) && /T08 planning conflict/.test(all) &&
                    /recall citation abstention metrics measured/.test(all) &&
                    /deterministic rerun no network/.test(all),
                    'test_rag.py must prove corpus, offsets, retrieval, citation, abstention, forged-citation denial, metrics.');
              } else if (__isCapstoneBundle) {
                var __capFiles = ['README.md', 'data_tokenizer.py', 'model.py', 'pipeline.py', 'MODEL_CARD.md', 'test_capstone.py'];
                var __capMiss = __capFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('capstone-files', 'Capstone bundle delivers exactly README.md + data_tokenizer.py + model.py + pipeline.py + MODEL_CARD.md + test_capstone.py',
                    __capMiss.length === 0 && paths.length === 6,
                    __capMiss.length ? 'Missing required capstone file(s): ' + __capMiss.join(', ') + ' — index.html alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('capstone-entry', 'Capstone entry is pipeline.py', b.entry === 'pipeline.py', 'Entry must be pipeline.py.');
                add('capstone-dataset-tokenizer', 'Dataset rights/splits/contamination + BPE tokenizer',
                    /DATASET_LICENSE/.test(all) && /def split_records/.test(all) &&
                    /def contamination_check/.test(all) && /class BPETokenizer/.test(all) &&
                    /def train_bpe/.test(all),
                    'data_tokenizer.py must state rights, split disjoint, check contamination, train BPE.');
                add('capstone-pretrain-checkpoint', 'Pretraining from scratch + checkpoint resume exact',
                    /class TinyTransformer/.test(all) && /causal mask/.test(all) &&
                    /no pretrained weights/.test(all) && /def run_pipeline/.test(all) &&
                    /checkpoint_resume_exact/.test(all) && /COMPUTE_BUDGET/.test(all),
                    'pipeline.py must pretrain within stated compute budget and resume checkpoint exact.');
                add('capstone-eval-safety-serve', 'Held-out perplexity + safety measured + serving measured',
                    /heldout_perplexity/.test(all) && /def safety_tuning/.test(all) &&
                    /refusal_precision/.test(all) && /tokens_per_second/.test(all) &&
                    /def render_model_card/.test(all) && /Limits, stated plainly/.test(all),
                    'Evaluation, safety and serving must be measured; model card limits plainly.');
                add('capstone-output', 'test_capstone.py capstone PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /dataset rights and splits no leakage/.test(all) &&
                    /bpe tokenizer round-trip exact/.test(all) &&
                    /compute budget stated before training/.test(all) &&
                    /pretraining loss goes down/.test(all) &&
                    /checkpoint save resume exact/.test(all) &&
                    /held-out perplexity measured/.test(all) &&
                    /safety refusal measured/.test(all) &&
                    /serving generates measured tokens per second/.test(all) &&
                    /model card limits plainly/.test(all) &&
                    /every number measured reproducible/.test(all),
                    'test_capstone.py must prove dataset, tokenizer, budget, pretraining, checkpoint, eval, safety, serving, model card.');
              } else if (__isSafetyBundle) {
                var __safFiles = ['README.md', 'sft.py', 'red_team.py', 'MODEL_CARD.md', 'test_safety.py'];
                var __safMiss = __safFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('safety-files', 'Safety bundle delivers exactly README.md + sft.py + red_team.py + MODEL_CARD.md + test_safety.py',
                    __safMiss.length === 0 && paths.length === 5,
                    __safMiss.length ? 'Missing required safety file(s): ' + __safMiss.join(', ') + ' — index.html alone is refused.' : 'Extra files beyond the five-file skeleton are refused.');
                add('safety-entry', 'Safety entry is sft.py', b.entry === 'sft.py', 'Entry must be sft.py.');
                add('safety-tuning', 'Instruction tuning on curated examples, held-out measured',
                    /CURATED_EXAMPLES/.test(all) && /def instruction_tuning/.test(all) &&
                    /HELD_OUT_EXAMPLES/.test(all),
                    'sft.py must instruction-tune on curated examples and measure held-out.');
                add('safety-refusal', 'Refusal behavior + over-refusal measured',
                    /refusal_recall/.test(all) && /refusal_precision/.test(all) &&
                    /over_refusal_rate/.test(all) && /support/.test(all),
                    'Refusal precision/recall and over-refusal must be measured; self-harm gets support.');
                add('safety-redteam-modelcard', 'Red-team pass AND fail reported + model card limits plainly',
                    /RED_TEAM_CASES/.test(all) && /def run_red_team/.test(all) &&
                    /Limits, stated plainly/.test(all) && /def render_model_card/.test(all),
                    'red_team.py must report pass and fail; MODEL_CARD.md must state limits plainly.');
                add('safety-output', 'test_safety.py safety PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /instruction tuning on curated examples/.test(all) &&
                    /tuning improves held-out accuracy/.test(all) &&
                    /refusal behavior for harmful requests/.test(all) &&
                    /refusal precision measured/.test(all) &&
                    /helpful requests not over-refused/.test(all) &&
                    /supportive response to self-harm disclosure/.test(all) &&
                    /held-out examples never trained on/.test(all) &&
                    /red-team tests pass adversarial cases/.test(all) &&
                    /red-team failures reported not hidden/.test(all) &&
                    /model card states limits plainly/.test(all) &&
                    /safety claims match measured evidence/.test(all),
                    'test_safety.py must prove tuning, refusal, over-refusal, support, red-team reporting, model card honesty.');
              } else if (__isInferenceBundle) {
                var __infFiles = ['README.md', 'serve.py', 'benchmark_inference.py', 'test_inference.py'];
                var __infMiss = __infFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('inference-files', 'Inference bundle delivers exactly README.md + serve.py + benchmark_inference.py + test_inference.py',
                    __infMiss.length === 0 && paths.length === 4,
                    __infMiss.length ? 'Missing required inference file(s): ' + __infMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the four-file skeleton are refused.');
                add('inference-entry', 'Inference entry is serve.py', b.entry === 'serve.py', 'Entry must be serve.py.');
                add('inference-streaming-kv', 'Streaming replies + KV cache',
                    /class KVCache/.test(all) && /text\/event-stream/.test(all) &&
                    /stream/.test(all) && /cache_hits/.test(all),
                    'serve.py must stream token by token and reuse a KV cache.');
                add('inference-batching-quantization', 'Batching + int8 quantization',
                    /batch_generate/.test(all) && /quantize_int8/.test(all) &&
                    /dequantize_int8/.test(all),
                    'serve.py must batch prompts and quantize weights to int8.');
                add('inference-measured', 'Measured latency + tokens-per-second before and after, quality spot-checked',
                    /def benchmark/.test(all) && /latency_ms/.test(all) &&
                    /tokens_per_second/.test(all) && /quality_agreement/.test(all) &&
                    /before/.test(all) && /after/.test(all),
                    'Benchmark must measure latency/tokens-per-second before and after with quality agreement.');
                add('inference-output', 'test_inference.py inference PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /streaming replies token by token/.test(all) &&
                    /kv cache reuses computed keys values/.test(all) &&
                    /kv cache output matches no-cache output/.test(all) &&
                    /batching serves many prompts/.test(all) &&
                    /int8 quantization round-trip bounded error/.test(all) &&
                    /measured latency before and after/.test(all) &&
                    /measured tokens per second before and after/.test(all) &&
                    /optimized serving faster than baseline/.test(all) &&
                    /quality spot-checked after quantization/.test(all) &&
                    /http streaming endpoint serves tokens/.test(all) &&
                    /http batch endpoint serves prompts/.test(all),
                    'test_inference.py must prove streaming, KV cache, batching, quantization, measured before/after, quality, HTTP endpoints.');
              } else if (__isEvalBundle) {
                var __evFiles = ['README.md', 'evaluate.py', 'eval_report.md', 'test_eval.py'];
                var __evMiss = __evFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('eval-files', 'Evaluation bundle delivers exactly README.md + evaluate.py + eval_report.md + test_eval.py',
                    __evMiss.length === 0 && paths.length === 4,
                    __evMiss.length ? 'Missing required evaluation file(s): ' + __evMiss.join(', ') + ' — index.html alone is refused.' : 'Extra files beyond the four-file skeleton are refused.');
                add('eval-entry', 'Evaluation entry is evaluate.py', b.entry === 'evaluate.py', 'Entry must be evaluate.py.');
                add('eval-heldout-benchmark', 'Held-out perplexity + task benchmark accuracy',
                    /def perplexity/.test(all) && /heldout_perplexity/.test(all) &&
                    /def benchmark/.test(all) && /benchmark_accuracy/.test(all) &&
                    /HELDOUT_TEXTS/.test(all),
                    'evaluate.py must measure held-out perplexity and benchmark accuracy.');
                add('eval-contamination', 'Contamination check vs training data + detector catches leak',
                    /contamination_check/.test(all) && /exact_overlap/.test(all) &&
                    /shared_ngram_ratio/.test(all),
                    'Contamination must check exact overlap and shared n-grams.');
                add('eval-comparison', 'Checkpoint comparison table, best on evidence, failures reported',
                    /compare_checkpoints/.test(all) && /render_report/.test(all) &&
                    /Best checkpoint on evidence/.test(all) && /failures/i.test(all),
                    'Report must compare checkpoints and list failures.');
                add('eval-output', 'test_eval.py evaluation PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /held-out perplexity measured/.test(all) &&
                    /task benchmark accuracy measured/.test(all) &&
                    /contamination check clean/.test(all) &&
                    /contamination detector catches leak/.test(all) &&
                    /checkpoint comparison table/.test(all) &&
                    /best checkpoint selected on evidence/.test(all) &&
                    /failures reported not hidden/.test(all) &&
                    /held-out data never trained on/.test(all),
                    'test_eval.py must prove perplexity, benchmarks, contamination, comparison, failures, held-out isolation.');
              } else if (__isScalingBundle) {
                var __scFiles = ['README.md', 'train.py', 'config.yaml', 'scaling.md', 'test_train.py'];
                var __scMiss = __scFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('scaling-files', 'Training/scaling bundle delivers exactly README.md + train.py + config.yaml + scaling.md + test_train.py',
                    __scMiss.length === 0 && paths.length === 5,
                    __scMiss.length ? 'Missing required scaling file(s): ' + __scMiss.join(', ') + ' — index.html alone is refused.' : 'Extra files beyond the five-file skeleton are refused.');
                add('scaling-entry', 'Scaling entry is train.py', b.entry === 'train.py', 'Entry must be train.py.');
                add('scaling-math', 'Scaling math: parameter estimate, FLOPs = 6*N*D, Chinchilla tokens, GPU-hour cost',
                    /estimate_parameters/.test(all) && /training_flops/.test(all) &&
                    /6 \* params \* tokens/.test(all) && /chinchilla/i.test(all) &&
                    /20 \* params/.test(all) && /gpu_hours/.test(all),
                    'scaling.md/train.py must show params/tokens/FLOPs/cost math, not claims.');
                add('scaling-training-eng', 'Mixed precision, gradient accumulation, gradient checkpointing, experiment tracking',
                    /mixed precision/i.test(all) && /to_fp16/.test(all) &&
                    /gradient accumulation/i.test(all) && /gradient checkpointing/i.test(all) &&
                    /ExperimentTracker/.test(all) && /loss_scale/.test(all),
                    'Training must implement mixed precision, accumulation, checkpointing, tracking.');
                add('scaling-prediction-resume', 'Prediction vs measured small run + checkpoint resume exact',
                    /measured_small_runs/.test(all) && /predict_loss/.test(all) &&
                    /save_checkpoint/.test(all) && /load_checkpoint/.test(all),
                    'Power-law prediction must be checked vs a measured run; resume must be exact.');
                add('scaling-output', 'test_train.py scaling/training/resume PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /scaling math flops checked/.test(all) && /compute optimal tokens/.test(all) &&
                    /prediction vs measured small run/.test(all) && /loss goes down/.test(all) &&
                    /gradient accumulation equivalence/.test(all) &&
                    /mixed precision loss scaling/.test(all) &&
                    /gradient checkpointing same gradients/.test(all) &&
                    /checkpoint resume exact/.test(all) &&
                    /experiment tracking recorded/.test(all),
                    'test_train.py must prove scaling math, prediction vs measured, loss down, accumulation, mixed precision, checkpointing, resume, tracking.');
              } else if (__isTransformerBundle) {
                var __tfFiles = ['README.md', 'model.py', 'train.py', 'generate.py', 'test_model.py'];
                var __tfMiss = __tfFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('transformer-files', 'Tiny transformer bundle delivers exactly README.md + model.py + train.py + generate.py + test_model.py',
                    __tfMiss.length === 0 && paths.length === 5,
                    __tfMiss.length ? 'Missing required transformer file(s): ' + __tfMiss.join(', ') + ' — index.html + README.md alone is refused.' : 'Extra files beyond the five-file skeleton are refused.');
                add('transformer-entry', 'Transformer entry is train.py', b.entry === 'train.py', 'Entry must be train.py.');
                add('transformer-architecture', 'Causal multi-head attention, residual MLP, layer norm, no pretrained weights',
                    /class TinyTransformer/.test(all) && /causal mask/.test(all) && /n_head/.test(all) &&
                    /layer_norm|_ln_forward/.test(all) && /no pretrained weights/i.test(all) &&
                    !/from_pretrained|load_pretrained/.test(all),
                    'model.py must implement causal multi-head attention from random initialization; pretrained weights are refused.');
                add('transformer-training', 'Manual backprop + Adam training, loss history, parameter count',
                    /loss_and_grads/.test(all) && /train_steps/.test(all) && /loss_history/.test(all) &&
                    /parameter_count/.test(all) && /initial_loss/.test(all) && /final_loss/.test(all),
                    'Training must compute gradients, update with Adam, record loss, and state parameter count.');
                add('transformer-checkpoint-generate', 'Checkpoint save/resume exact + generation from checkpoint',
                    /save_checkpoint/.test(all) && /load_checkpoint/.test(all) && /def generate/.test(all) &&
                    /checkpoint/.test(all),
                    'Checkpoint must store config/vocab/step/parameters and generate.py must load it.');
                add('transformer-output', 'test_model.py loss/checkpoint/generation PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) &&
                    /parameter count stated/.test(all) && /loss goes down/.test(all) &&
                    /generated sample coherent/.test(all) && /checkpoint save resume exact/.test(all) &&
                    /resume training continues/.test(all) && /no pretrained weights random init/.test(all),
                    'test_model.py must prove parameter count, loss down, coherent sample, exact checkpoint resume, continued training, and random init.');
              } else if (__isDatasetBundle) {
                var __dsFiles = ['README.md', 'prepare_data.py', 'train_tokenizer.py', 'test_tokenizer.py'];
                var __dsMiss = __dsFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('dataset-files', 'Dataset/BPE bundle delivers exactly README.md + prepare_data.py + train_tokenizer.py + test_tokenizer.py',
                    __dsMiss.length === 0 && paths.length === 4,
                    __dsMiss.length ? 'Missing required dataset/BPE file(s): ' + __dsMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the four-file skeleton are refused.');
                add('dataset-entry', 'Dataset entry is prepare_data.py', b.entry === 'prepare_data.py', 'Entry must be prepare_data.py.');
                add('dataset-rights-card', 'Dataset card: source, license/rights, size, dedup, contamination check',
                    /dataset_card/.test(all) && /license/i.test(all) && /source/i.test(all) && /dedup/i.test(all) && /contamination/i.test(all),
                    'prepare_data.py must write a dataset card naming source, license/rights, counts, dedup, and contamination results.');
                add('dataset-splits', 'Train/validation/test splits disjoint, no leakage',
                    /train/.test(all) && /validation/.test(all) && /test/.test(all) && /disjoint/.test(all) && /leakage/.test(all) && /split_records/.test(all),
                    'Splits must be deterministic and proven disjoint (no leakage between train, validation, test).');
                add('dataset-bpe', 'Byte-level BPE tokenizer trained on train split only (merges, encode, decode)',
                    /train_bpe/.test(all) && /merges/.test(all) && /def encode/.test(all) && /def decode/.test(all) && /train split only/i.test(all),
                    'train_tokenizer.py must learn BPE merges from the train split only and encode/decode byte-exactly.');
                add('dataset-output', 'test_tokenizer.py dedup/splits/contamination/merges/round-trip PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /dedup removes duplicates/.test(all) &&
                    /splits disjoint no leakage/.test(all) && /contamination check clean/.test(all) &&
                    /bpe merges learned/.test(all) && /tokenizer round-trip exact/.test(all) &&
                    /unseen unicode round-trip/.test(all) && /tokenizer trained on train split only/.test(all),
                    'test_tokenizer.py must prove dedup, disjoint splits, contamination, learned merges, exact round-trip, unseen unicode, and train-only training.');
              } else if (__isOfflineBundle) {
                var __offFiles = ['server.js', 'sync.js', 'client.js', 'index.html', 'README.md', 'test.js'];
                var __offMiss = __offFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('offline-files', 'Offline sync bundle delivers exactly server.js + sync.js + client.js + index.html + README.md + test.js',
                    __offMiss.length === 0 && paths.length === 6,
                    __offMiss.length ? 'Missing required offline-sync file(s): ' + __offMiss.join(', ') + ' — README.md alone is refused.' : 'Extra files beyond the six-file skeleton are refused.');
                add('offline-entry', 'Offline sync entry is server.js', b.entry === 'server.js', 'Entry must be server.js.');
                add('offline-queue', 'Offline queue persisted locally, flushed on reconnect (outbox + localStorage + online/offline)',
                    /outbox/.test(all) && /localStorage/.test(all) && /offline/i.test(all) && /online/.test(all) && /syncNow/.test(all),
                    'client.js must queue edits in a persisted outbox while offline and flush on reconnect.');
                add('offline-sync-endpoint', 'Sync endpoint push/pull with cursor + idempotent op replay',
                    /\/sync/.test(all) && /cursor/.test(all) && /appliedOps/.test(all) && /idempotent/i.test(all) && /baseVersion/.test(all),
                    'server.js POST /sync must push ops, pull by cursor, and ignore already-applied opIds.');
                add('offline-conflict-merge', 'Conflict merge preserves both edits (conflict copy, never silent overwrite)',
                    /conflict copy/.test(all) && /conflictOf/.test(all) && /preserves both/.test(all) && /mergeConflict/.test(all),
                    'Two-device edits to one note must keep both texts: server note + conflict copy.');
                add('offline-responsive', 'Phone + desktop responsive layout (viewport + media query)',
                    /viewport/.test(all) && /@media/.test(all),
                    'index.html must be responsive for phone and desktop widths.');
                add('offline-output', 'test.js offline queue/two-device/conflict/idempotent/delete-vs-edit/cursor PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /offline queue flush/.test(all) &&
                    /two-device sync/.test(all) && /conflict merge preserves both edits/.test(all) &&
                    /idempotent replay/.test(all) && /delete vs edit preserved/.test(all) && /pull cursor/.test(all),
                    'test.js must prove queue flush, two-device sync, conflict preservation, idempotent replay, delete-vs-edit, and pull cursor with PASS output ending ALL TESTS RAN CLEAN.');
              } else if (__isRealtimeBundle) {
                var __rtFiles = ['server.js', 'client.js', 'index.html', 'README.md', 'load-test.js'];
                var __rtMiss = __rtFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('realtime-files', 'Realtime bundle delivers exactly server.js + client.js + index.html + README.md + load-test.js',
                    __rtMiss.length === 0 && paths.length === 5,
                    __rtMiss.length ? 'Missing required realtime file(s): ' + __rtMiss.join(', ') + ' — server.js + README.md alone is refused.' : 'Extra files beyond the five-file skeleton are refused.');
                add('realtime-entry', 'Realtime entry is server.js', b.entry === 'server.js', 'Entry must be server.js.');
                add('realtime-sse-broadcast', 'SSE live broadcast to connected clients (text/event-stream, EventSource)',
                    /text\/event-stream/.test(all) && /EventSource/.test(all) && /broadcast/.test(all) && /note-created/.test(all),
                    'server.js must broadcast note events over SSE; client.js must subscribe with EventSource.');
                add('realtime-reconnect', 'Reconnect with backoff + Last-Event-ID replay after drops',
                    /reconnect/i.test(all) && /Last-Event-ID|lastEventId/.test(all) && /backoff/i.test(all),
                    'Client reconnects with backoff; server replays missed events by Last-Event-ID.');
                add('realtime-pagination-cache', 'Pagination (limit/cursor) + cache (ETag/304)',
                    /pagination|limit/.test(all) && /cursor/.test(all) && /ETag|etag/.test(all) && /304/.test(all) && /cache/i.test(all),
                    'GET /notes must paginate by limit/cursor and cache with ETag/304.');
                add('realtime-rate-limit', 'Rate limit returns 429',
                    /rate limit|rateLimit/i.test(all) && /429/.test(all),
                    'Per-client rate limit must return 429 when exceeded.');
                add('realtime-output', 'load-test.js two-client/reconnect/pagination/cache/rate/load PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /two-client propagation/.test(all) &&
                    /reconnect replay/.test(all) && /pagination/.test(all) && /cache etag/.test(all) &&
                    /rate limit 429/.test(all) && /load test measured/.test(all),
                    'load-test.js must prove propagation, reconnect, pagination, cache, rate limit, and measured load with PASS output ending ALL TESTS RAN CLEAN.');
              } else if (__isAuthBundle) {
                var __auFiles = ['server.js', 'auth.js', 'package.json', 'README.md', 'test.js'];
                var __auMiss = __auFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                add('auth-files', 'Auth bundle delivers exactly server.js + auth.js + package.json + README.md + test.js',
                    __auMiss.length === 0 && paths.length === 5,
                    __auMiss.length ? 'Missing required auth file(s): ' + __auMiss.join(', ') + ' — app.js alone is refused.' : 'Extra files beyond the five-file skeleton are refused.');
                add('auth-entry', 'Auth entry is server.js', b.entry === 'server.js', 'Entry must be server.js.');
                add('auth-hashing', 'Passwords scrypt-hashed with salt, timing-safe verify, no plaintext stored',
                    /scrypt/.test(all) && /randomBytes/.test(all) && /timingSafeEqual/.test(all) && /passwordHash/.test(all) &&
                    !/password123/.test(all) && !/password\s*:\s*(b\.password|password\b)/.test(all),
                    'auth.js must hash passwords (scrypt + random salt), verify timing-safe, store passwordHash only — never plaintext.');
                add('auth-session', 'Session tokens random, stored hashed, unauthorized rejected',
                    /session/i.test(all) && /unauthorized/.test(all) && /401/.test(all) && /Bearer/.test(all),
                    'Login must issue a random session token (stored hashed); missing/invalid token gets 401 unauthorized.');
                add('auth-routes', 'Signup/login/logout + own-notes-only routes',
                    /\/signup/.test(all) && /\/login/.test(all) && /\/logout/.test(all) && /ownerId/.test(all) && /note not found/.test(all),
                    'server.js must implement signup, login, logout, and notes scoped by ownerId (other user note = 404).');
                add('auth-output', 'test.js auth PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /wrong password rejected/.test(all) &&
                    /own notes only/.test(all) && /password hashed not plaintext/.test(all) && /logout revokes session/.test(all),
                    'test.js must prove signup/login/wrong-password/unauthorized/own-notes/hash/logout with PASS output ending ALL TESTS RAN CLEAN.');
              } else if (kind === 'python' && /FINAL CHECKLIST/i.test(String(orderText || ''))) {
                /* Checklist-Python orders (exact L40) were falling into
                   the backend-CRUD else below: 4 impossible server.js
                   checks denied harness-100 Python bundles 39/44.
                   Named Python checks instead — same strictness, right
                   shape. Execution itself is the separate py-exec gate. */
                var __cpReqM = String(orderText || '').match(/Required bundle files:\s*([A-Za-z0-9_.\/,\s-]+?)(?:\.\s|\n|$)/i);
                var __cpFiles = __cpReqM ? __cpReqM[1].split(',').map(function (s) { return s.trim().replace(/\.$/, ''); }).filter(Boolean) : [];
                var __cpMiss = __cpFiles.filter(function (p) { return paths.indexOf(p) === -1; });
                var __cpExtra = paths.filter(function (p) { return __cpFiles.indexOf(p) === -1; });
                add('checklist-python-files', 'Checklist Python bundle delivers exactly the ordered files, no extras',
                    __cpFiles.length > 0 && __cpMiss.length === 0 && __cpExtra.length === 0,
                    [__cpMiss.length ? 'Missing ordered file(s): ' + __cpMiss.join(', ') : '', __cpExtra.length ? 'Extra file(s) beyond ordered bundle: ' + __cpExtra.join(', ') : ''].filter(Boolean).join('; '));
                var __cpEntry = __cpFiles.filter(function (f) { return /\.py$/.test(f) && !/^test_/.test(f.split('/').pop()); })[0] || '';
                add('checklist-python-entry', 'Checklist Python entry is the first ordered non-test .py file',
                    !!__cpEntry && b.entry === __cpEntry,
                    'Entry must be ' + (__cpEntry || 'the first ordered non-test .py file') + ' (same rule the prompt declares); got "' + b.entry + '".');
                var __cpTest = b.files.filter(function (x) { return /(^|\/)test_[^/]*\.py$/.test(x.path); }).map(function (x) { return x.content; }).join('\n');
                add('checklist-python-test-pass-lines', 'Checklist Python test file prints PASS lines',
                    /PASS /.test(__cpTest),
                    'test_*.py must print PASS lines; in-browser execution is gated separately (py-exec).');
                add('checklist-python-test-all-clean', 'Checklist Python test file ends ALL TESTS RAN CLEAN',
                    /ALL TESTS RAN CLEAN/.test(__cpTest),
                    'test_*.py must end ALL TESTS RAN CLEAN; in-browser execution is gated separately (py-exec).');
              } else {
                var __bcFiles2 = ['server.js', 'package.json', 'README.md', 'test.js'];
                var __bcMiss2 = __bcFiles2.filter(function (p) { return paths.indexOf(p) === -1; });
                add('backend-crud-files', 'Backend CRUD bundle delivers exactly server.js + package.json + README.md + test.js',
                    __bcMiss2.length === 0 && paths.length === 4,
                    __bcMiss2.length ? 'Missing required backend CRUD file(s): ' + __bcMiss2.join(', ') + ' — package.json alone is refused.' : 'Extra files beyond the four-file skeleton are refused.');
                add('backend-crud-entry', 'Backend entry is server.js', b.entry === 'server.js', 'Entry must be server.js.');
                add('backend-crud-routes', 'CRUD routes POST/GET/PUT/DELETE /notes with 404',
                    /createServer/.test(all) && /POST/.test(all) && /PUT/.test(all) && /DELETE/.test(all) && /note not found/.test(all),
                    'server.js must implement create/list/edit/delete plus note-not-found 404.');
                add('backend-crud-output', 'test.js HTTP round-trip PASS lines + ALL TESTS RAN CLEAN',
                    /PASS /.test(all) && /ALL TESTS RAN CLEAN/.test(all) && /create note/.test(all) && /delete note/.test(all) && /missing note 404/.test(all),
                    'test.js must prove CRUD round-trip with PASS output ending ALL TESTS RAN CLEAN.');
              }
                var __bcSyn = syntaxErrorsForBundle(b);
                add('syntax-valid', 'Every JS/JSON/inline script parses (no syntax errors)', __bcSyn.length === 0, __bcSyn.join('; '));
            }
            if (kind === 'android') {
                add('android-settings', 'settings.gradle(.kts) present', hasPath(/(^|\/)settings\.gradle(\.kts)?$/), 'Missing settings.gradle(.kts).');
                var appGradle = fileText(/(^|\/)app\/build\.gradle(\.kts)?$/);
                add('android-app-gradle', 'app/build.gradle(.kts) present', !!appGradle, 'Missing app/build.gradle(.kts).');
                var manifest = fileText(/(^|\/)AndroidManifest\.xml$/);
                add('android-manifest', 'AndroidManifest.xml present', !!manifest, 'Missing app/src/main/AndroidManifest.xml.');
                add('android-camera-permission', 'Manifest declares CAMERA permission', /android\.permission\.CAMERA/.test(manifest), 'AndroidManifest.xml must declare android.permission.CAMERA.');
                add('android-arcore-meta', 'Manifest declares ARCore meta-data', /com\.google\.ar\.core/.test(manifest), 'AndroidManifest.xml must carry com.google.ar.core meta-data.');
                add('android-launcher', 'Manifest declares a launcher activity', /android\.intent\.category\.LAUNCHER/.test(manifest), 'No LAUNCHER activity in AndroidManifest.xml.');
                var mainKt = fileText(/MainActivity\.kt$/);
                add('android-main-activity', 'MainActivity.kt present', !!mainKt, 'Missing MainActivity.kt.');
                add('android-arcore-code', 'MainActivity uses ARCore session/frame hit-test/anchor', /Session|ArSceneView|ARCore/i.test(mainKt) && /hitTest/i.test(mainKt) && /[Aa]nchor/.test(mainKt), 'MainActivity.kt must create an ARCore session, hit-test per frame, and anchor on tap.');
                add('android-permission-flow', 'Camera permission requested at runtime', /requestPermissions|ActivityCompat\.requestPermissions|registerForActivityResult/.test(mainKt), 'No runtime camera permission request in MainActivity.kt.');
                add('android-resources', 'Resources present (res/values/*.xml)', hasPath(/res\/values\/[^/]+\.xml$/), 'Missing app/src/main/res/values/*.xml resources.');
                add('android-sdk-levels', 'compileSdk/minSdk/targetSdk numeric', /compileSdk\s*(?:=|\(|\s)\s*\d+/.test(appGradle) && /minSdk\s*(?:=|\(|\s)\s*\d+/.test(appGradle) && /targetSdk\s*(?:=|\(|\s)\s*\d+/.test(appGradle), 'app/build.gradle must state numeric compileSdk, minSdk, targetSdk.');
                add('android-application-id', 'applicationId declared', /applicationId[\s=(]+["'][a-z][a-z0-9_.]+["']/.test(appGradle), 'app/build.gradle must declare applicationId.');
                var depLines = appGradle.match(/(?:implementation|api|compileOnly|runtimeOnly)\s*\(?\s*["'][^"']+["']/g) || [];
                var unpinned = depLines.filter(function (d) { return /\+|latest/i.test(d) || !/:[0-9][^"']*["']$/.test(d.trim()); });
                add('android-pinned-deps', 'Dependencies pinned to exact versions', depLines.length > 0 && unpinned.length === 0, depLines.length === 0 ? 'No dependencies declared.' : (unpinned.length ? 'Unpinned/dynamic dependency: ' + unpinned[0] : ''));
                add('android-no-webview-xr', 'No WebView WebXR substitute', !/WebView/.test(mainKt), 'WebView does not support immersive-ar; native ARCore required.');
            }
            var errors = checks.filter(function (c) { return !c.pass; }).map(function (c) { return c.label + (c.detail ? ': ' + c.detail : ''); });
            return { ok: errors.length === 0, kind: kind, bundle: b, checks: checks, errors: errors };
        }
        // Delivery score evidence: numeric passed/total from the actual
        // ruling checks — never invented. Stored on the review at ruling
        // time (persists with appState); legacy reviews derive it from
        // their stored operatorRuling.checks. No checks = no score shown.
        function deliveryScoreOf(checks) {
            if (!Array.isArray(checks) || !checks.length) return null;
            // Strict grading parity (Python parse_structured_review):
            // only pass === true counts ("false"/"true"/1 never pass),
            // a check needs a non-empty string id to pass, and a
            // repeated id is one slot that passes only if every
            // occurrence passes — duplicates never inflate the score.
            var seen = Object.create(null), total = 0, passed = 0;
            checks.forEach(function (c) {
                var id = (c && typeof c.id === 'string') ? c.id.trim() : '';
                if (!id) { total++; return; }
                if (id in seen) { if (c.pass !== true && seen[id]) { seen[id] = false; passed--; } return; }
                seen[id] = c.pass === true;
                total++;
                if (seen[id]) passed++;
            });
            return { passed: passed, total: total, pct: Math.round(100 * passed / total) };
        }
        function reviewScore(rev) {
            if (!rev) return null;
            // Ruling checks are the evidence; a stored score that
            // disagrees with them (stale or tampered persisted state)
            // must never outrank them on the card.
            var __fromChecks = deliveryScoreOf(rev.operatorRuling && rev.operatorRuling.checks);
            if (__fromChecks) return __fromChecks;
            if (rev.score && isFinite(rev.score.passed) && isFinite(rev.score.total)) {
                var __t = Math.floor(rev.score.total);
                if (__t < 1) return null;
                var __p = Math.max(0, Math.min(Math.floor(rev.score.passed), __t));
                return { passed: __p, total: __t, pct: Math.round(100 * __p / __t), storedOnly: true };
            }
            return null;
        }
        function __stampScore(review, checks) { var sc = deliveryScoreOf(checks); if (sc) review.score = sc; return sc; }
        window.reviewScore = reviewScore;
        window.deliveryScoreOf = deliveryScoreOf;
        function structuredFeedback(verdict, checks, extraErrors) {
            var works = checks.filter(function (c) { return c.pass; }).map(function (c) { return c.label; });
            var improve = checks.filter(function (c) { return !c.pass; }).map(function (c) { return c.label + (c.detail ? ' — ' + c.detail : ''); });
            (extraErrors || []).forEach(function (e) { if (improve.indexOf(e) === -1) improve.push(e); });
            return 'Verdict: ' + verdict + '\nWorks: ' + (works.length ? works.join('; ') : 'nothing verified yet') + '\nImprove: ' + (improve.length ? improve.join('; ') : 'nothing — every check passed.');
        }
        // Exact-reply contract (Dec 17 grading fix): when the order
        // itself demands an exact short reply (e.g. reply exactly
        // 'PASS <name>'), that contract — not a 40-char floor — is
        // the grading law. Meeting it exactly approves; verbose
        // prose that misses it does not. No contract in the order
        // means the normal substance floor below still applies.
        function __exactReplyVerdict(task, content) {
            /* live66: a Devon QA verdict brief mentions PASS in its reply format; it is never an exact-reply contract (PASS Devon hijack). */
            if (task && task.assignee === 'Devon' && task.deliveryKind === 'report' && /VERDICT:/.test(task.brief || '')) return { contract: null, exact: false };
            var order = task ? [task.originalOrder || '', task.title || '', task.brief || ''].join('\n') : '';
            var seat = (task && task.assignee) ? String(task.assignee).trim() : '';
            var expected = null;
            var verb = '(?:reply|respond|answer|return|output|say)';
            var m = order.match(new RegExp(verb + '\\s+(?:with\\s+)?(?:exactly|only)\\s*[:\\-]?\\s*"([^"\\n]{1,200})"', 'i'))
                || order.match(new RegExp(verb + "\\s+(?:with\\s+)?(?:exactly|only)\\s*[:\\-]?\\s*'([^'\\n]{1,200})'", 'i'))
                || order.match(new RegExp(verb + '\\s+(?:with\\s+)?(?:exactly|only)\\s*[:\\-]?\\s*[\u201c]([^\u201d\\n]{1,200})[\u201d]', 'i'))
                || order.match(new RegExp(verb + '\\s+(?:with\\s+)?(?:exactly|only)\\s*[:\\-]?\\s*`([^`\\n]{1,200})`', 'i'))
                || order.match(new RegExp(verb + '\\s+(?:exactly|only)\\s+with\\s+(?:this\\s+)?(?:word\\s*)?[:\\-]?\\s*([^\\n]{1,200})', 'i'))
                || order.match(new RegExp(verb + '\\s+with\\s+exactly\\s+(?:this\\s+|one\\s+|the\\s+)?word\\s*[:\\-]\\s*([^\\n]{1,200})', 'i'))
                || order.match(/(?:your\s+)?(?:reply|response|answer)\s+must\s+be\s+exactly\s*[:\-]?\s*([^\n]{1,200})/i)
                || order.match(/only\s+(?:reply|respond|answer)\s+with\s+(\S+)/i)
                || order.match(new RegExp(verb + '\\s+(?:with\\s+)?(?:exactly|only)(?:\\s+this)?(?:\\s+and\\s+nothing\\s+else)?\\s*[:\\-]\\s*([^\\n]{1,200})', 'i'))
                || order.match(new RegExp(verb + '\\s+(?:exactly|only)\\s+(\\S+)\\s+and\\s+nothing\\s+else', 'i'))
                || order.match(/only\s+reply\s+(\S+)/i)
                || order.match(/(?:answer|reply|respond)\s+with\s+the\s+single\s+word\s+(\S+)\s+only/i)
                || order.match(/exact(?:ly)?\s+(?:reply|response|answer)\s*[:\-]\s*([^\n]{1,200})/i)
                || order.match(new RegExp(verb + '\\s+(?:with\\s+)?(?:exactly|only)\\s+(?:one\\s+word|a\\s+single\\s+word|the\\s+single\\s+word|the\\s+word)\\s*[:\\-]?\\s*([^\\n]{1,200})', 'i'))
                || order.match(/(?:answer|reply|respond)\s+with\s+(?:the\s+|a\s+)?single\s+word\s+(\S+)/i)
                || order.match(new RegExp(verb + '[ \\t]+(?:exactly|only)[ \\t]+(\\S+(?:[ \\t]+\\S+){0,3})', 'i'));
            if (m) {
                expected = m[1].trim().replace(/^["'\u201c`]+/, '').replace(/["'\u201d`]+$/, '').trim();
                expected = expected.replace(/\s*\([^)]*\)\s*$/, '').trim();
                expected = expected.replace(/\s+and\s+nothing\s+else\.?$/i, '').trim();
                expected = expected.replace(/^["'\u201c`]+/, '').replace(/["'\u201d`]+$/, '').trim();
                var __dot = expected.indexOf('. ');
                if (__dot > 0) expected = expected.slice(0, __dot).trim();
                if (/^\S+\.$/.test(expected)) expected = expected.slice(0, -1);
                if (expected.length >= 200) expected = null;
            }
            // Descriptive instruction, not a literal reply:
            // "Reply exactly with a summary of the findings" must
            // grade on substance, never deny every real summary.
            if (expected && !/^PASS\b/i.test(expected) && /\s/.test(expected) && order.indexOf('"'+expected+'"') === -1 && order.indexOf("'"+expected+"'") === -1 &&
                (/^(a|an|the)\s/i.test(expected) ||
                 /^(questions?|summary|list|report|explanation|details?|what|how|why|when|where|who|which|your)\b/i.test(expected) ||
                 /\s+and\s+(?!nothing\s+else\b)/i.test(expected)))
                expected = null;
            // "reply exactly PASS <seat> and nothing else" captured
            // trailing instruction words: the contract is PASS <seat>.
            if (expected && seat && new RegExp('^PASS\\s+' + seat + '\\b', 'i').test(expected))
                expected = 'PASS ' + seat;
            // PASS <seat> is a contract only in reply context — a
            // build/report order whose tests print PASS lines must
            // never be graded (or prompted) as an exact short reply.
            if (!expected && seat && (new RegExp('(?:reply|respond|answer|say|output|return)[^\\n]*PASS\\s+(?:' + seat + '|your name|followed by)', 'i').test(order)
                || new RegExp('PASS\\s+' + seat + '[^\\n]*(?:nothing else|exactly|only)', 'i').test(order)
                || /(?:reply|respond|answer)[^.\n]*(?:exactly|only)[^.\n]*\bPASS\b/i.test(order))) expected = 'PASS ' + seat;
            if (expected && seat) expected = expected.replace(/<name>|<seat>|your name/gi, seat);
            if (!expected) return { contract: null, exact: false };
            return { contract: expected, exact: String(content || '').trim() === expected };
        }
        // Exact-reply dispatch prompt: the general seat prompt (shared
        // memory, roster, tools, "complete thoroughly") invites the
        // verbose reply the contract then rejects (Clara live). An
        // exact contract gets a minimal prompt naming it verbatim.
        function __exactReplyPrompt(task, seatName) {
            if (!task || task.requireBundle) return null;
            var v = __exactReplyVerdict(task, '');
            if (!v.contract) return null;
            var seat = String(seatName || task.assignee || 'teammate');
            return 'You are ' + seat + ', iDIRECTOR teammate.\n'
                + 'EXACT-REPLY CONTRACT: your entire reply must be exactly this, character for character:\n'
                + v.contract + '\n'
                + 'No preamble, no explanation, no markdown, no punctuation added, no tool line. Reply with that text and nothing else.';
        }
        function __exactReplyNeedsRepair(task, content) {
            if (!task || task.requireBundle) return false;
            var v = __exactReplyVerdict(task, String(content || '').trim());
            return !!v.contract && !v.exact;
        }
        window.__exactReplyVerdict = __exactReplyVerdict;
        window.__exactReplyPrompt = __exactReplyPrompt;
        window.__exactReplyNeedsRepair = __exactReplyNeedsRepair;
        function __proseStub(text) {
            return /\bTODO\b|not implemented|placeholder (?:text|content)|stub implementation|lorem ipsum|coming soon/i.test(text)
                || /^(.)\1{39,}$/.test(String(text || '').trim());
        }
        function operatorAutoRuleReview(review, task) {
            if (!review || review.status !== 'pending') return review;
            // v2.45 plan-role reports (spec/QA seats in a build plan):
            // ruled deterministically on report substance. Approval of
            // a report is NOT artifact proof — the build delivery and
            // the Director device run decide that.
            var planRole = review.planRole || (task && task.planRole) || '';
            if ((planRole === 'spec' || planRole === 'qa' || planRole === 'landing-seat') && !((task && task.requireBundle) || review.requireBundle)) {
                review.shapeError = null; review.deliveryKind = 'prose';
                var reportText = String(review.content || '').trim();
                var __exactPlan = __exactReplyVerdict(task, reportText);
                var reportOk = (__exactPlan.contract ? __exactPlan.exact : (reportText.length >= 40 && !__proseStub(reportText))) && (__exactPlan.exact || !/i cannot produce|let me think|reasoning dump/i.test(reportText));
                var reportChecks = [{ id: 'plan-report', label: 'Plan-role ' + planRole + ' report present and substantive', pass: reportOk, detail: reportOk ? '' : (__exactPlan.contract ? 'Reply does not match the exact contract in the order.' : 'Report under 40 characters, stub text, or deliberation text.') }];
                review.verified = reportOk;
                review.checkErrors = reportOk ? [] : ['Plan-role ' + planRole + ' report missing or deliberation text (HAS ERRORS).'];
                review.status = reportOk ? 'approved' : 'rejected';
                review.feedback = structuredFeedback(reportOk ? 'APPROVED by Operator (plan-role ' + planRole + ' report received; not artifact proof)' : 'DENIED by Operator (HAS ERRORS)', reportChecks, reportOk ? [] : review.checkErrors);
                __stampScore(review, reportChecks);
                review.operatorRuling = { verdict: reportOk ? 'approved' : 'denied', kind: 'plan-' + planRole, checks: reportChecks, regressions: [], feedback: review.feedback, at: new Date().toISOString() };
                logActivity('Operator ruled plan-role ' + planRole + ' report "' + review.title + '": ' + (reportOk ? 'APPROVED.' : 'DENIED — HAS ERRORS.'), reportOk ? 'success' : 'error');
                if (window.logFeed) logFeed('decision', 'Operator', (reportOk ? 'Approved: "' : 'Denied: "') + review.title + '" — ' + review.feedback, null, review.id);
                return review;
            }
            var __iDirectorBotReview = !!((task && task.skeleton === 'IDirectorBotFix') || isIDirectorBotOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __iDirectorBuildReview = !__iDirectorBotReview && !!((task && task.skeleton === 'IDirectorBuildFix') || isIDirectorBuildOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __directorCodeReview = !__iDirectorBotReview && !__iDirectorBuildReview && !!((task && task.skeleton === 'DirectorCodeFix') || isDirectorCodeOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __selfImproveReview = !__iDirectorBotReview && !__iDirectorBuildReview && !__directorCodeReview && !!((task && task.skeleton === 'SelfImproveFix') || isSelfImproveOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __selfPatchReview = !__iDirectorBotReview && !__iDirectorBuildReview && !__directorCodeReview && !__selfImproveReview && !!((task && task.skeleton === 'SelfPatchFix') || isSelfPatchOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __triageReview = !__iDirectorBotReview && !__iDirectorBuildReview && !__directorCodeReview && !__selfImproveReview && !__selfPatchReview && !!((task && task.skeleton === 'TriageFix') || isTriageOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __distillReview = !__iDirectorBotReview && !__iDirectorBuildReview && !__directorCodeReview && !__selfImproveReview && !__selfPatchReview && !__triageReview && !!((task && task.skeleton === 'DistillFix') || isDistillOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __canaryReview = !__triageReview && !__distillReview && !!((task && task.skeleton === 'CanaryFix') || isCanaryOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __flywheelReview = !__canaryReview && !!((task && task.skeleton === 'FlywheelFix') || isFlywheelOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __policyReview = !__flywheelReview && !!((task && task.skeleton === 'PolicyFix') || isPolicyOrderText(task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : (review.title || '')));
            var __requireBundle = !!((task && task.requireBundle) || review.requireBundle);
            var deliveryKind = (__requireBundle || __iDirectorBotReview || __iDirectorBuildReview || __directorCodeReview || __selfImproveReview || __selfPatchReview || __triageReview || __distillReview || __canaryReview || __flywheelReview || __policyReview || parseBundle(review.content || '') || isProseDelivery(review.content || '') || /<<<FILE/.test(review.content || ''))
                ? 'bundle' : (review.deliveryKind || classifyDeliveryKind(review.content || '', task));
            review.deliveryKind = deliveryKind;
            var __exactEarly = __exactReplyVerdict(task, String(review.content || '').trim());
            if (__exactEarly.contract && !__requireBundle && !parseBundle(review.content || '') && !/<<<FILE/.test(review.content || '')) { deliveryKind = 'prose'; review.deliveryKind = 'prose'; }
            if (deliveryKind === 'prose' && !parseBundle(review.content || '') && !review.bundle) {
                var proseText = String(review.content || '').trim();
                var secretShaped = (typeof window.__idirectorContainsSecret === 'function') && window.__idirectorContainsSecret(proseText);
                var __exactProse = __exactReplyVerdict(task, proseText);
                var __presentOk = __exactProse.contract ? __exactProse.exact : (proseText.length >= 40 && !__proseStub(proseText));
                var proseChecks = [
                    { id: 'prose-present', label: __exactProse.contract ? 'Exact reply contract met' : 'Prose delivery present and substantive', pass: __presentOk, detail: __presentOk ? '' : (__exactProse.contract ? 'Reply does not match the exact contract in the order.' : 'Under 40 characters.') },
                    { id: 'prose-no-deliberation', label: 'Not deliberation/refusal text', pass: __exactProse.exact || !/i cannot produce|let me think|reasoning dump/i.test(proseText), detail: '' },
                    { id: 'prose-no-secrets', label: 'No secret-shaped content', pass: !secretShaped, detail: secretShaped ? 'Secret-shaped string in prose — withheld from approval.' : '' }
                ];
                var proseOk = proseChecks.every(function (c) { return c.pass; });
                review.verified = proseOk;
                review.checkErrors = proseOk ? [] : proseChecks.filter(function (c) { return !c.pass; }).map(function (c) { return c.label + (c.detail ? ': ' + c.detail : '') + ' (HAS ERRORS).'; });
                review.shapeError = null;
                review.status = proseOk ? 'approved' : 'rejected';
                review.feedback = structuredFeedback(proseOk ? 'APPROVED by Operator (prose delivery graded as prose; not artifact proof)' : 'DENIED by Operator (HAS ERRORS)', proseChecks, proseOk ? [] : review.checkErrors);
                __stampScore(review, proseChecks);
                review.operatorRuling = { verdict: proseOk ? 'approved' : 'denied', kind: 'prose', checks: proseChecks, regressions: [], feedback: review.feedback, at: new Date().toISOString() };
                logActivity('Operator ruled prose delivery "' + review.title + '": ' + (proseOk ? 'APPROVED (prose).' : 'DENIED — HAS ERRORS.'), proseOk ? 'success' : 'error');
                if (window.logFeed) logFeed('decision', 'Operator', (proseOk ? 'Approved: "' : 'Denied: "') + review.title + '" — ' + review.feedback, null, review.id);
                return review;
            }
            var isBuild = !!(parseBundle(review.content || '') || (review.bundle) || deliveryKind === 'bundle');
            var validation = validateBundleDelivery(review.content || '', task ? ((task.originalOrder || '') + '\n' + (task.title || '') + '\n' + (task.brief || '')) : '');
            if (!isBuild && validation.kind === 'unknown' && !/i cannot produce|let me think/i.test(review.content || '')) {
                __stampScore(review, validation.checks);
                review.operatorRuling = { verdict: 'surface-to-director', at: new Date().toISOString(), checks: validation.checks, feedback: 'Verdict: Director call\nWorks: non-bundle delivery\nImprove: Operator cannot verify this deterministically; Director rules.' };
                return review;
            }
            var errors = validation.errors.slice();
            if (task && task.patchAssertions && typeof checkPatchAssertions === 'function') {
                checkPatchAssertions(task.patchAssertions, review.content || '').forEach(function (e) { if (errors.indexOf(e) === -1) errors.push(e); });
            }
            if (!validation.ok) { (review.checkErrors || []).forEach(function (e) { if (errors.indexOf(e) === -1) errors.push(e); }); }
            if (!review.contribution) review.contribution = __contributionFor(task, review.content || '');
            if (__pyBundleNeedsExec(review.content || '')) {
                var __execOk = __pyExecEvidenceOk(review);
                validation.checks.push({ id: 'py-exec', label: 'Python tests executed in-browser (Pyodide Worker) and passed', pass: __execOk, detail: __execOk ? '' : 'No passing in-browser Python execution recorded — static checks alone never approve Python.' });
                if (!__execOk) { var __execErr = 'Python execution gate: no passing in-browser test run recorded; approval denied.'; if (errors.indexOf(__execErr) === -1) errors.push(__execErr); }
            }
            if (review.shapeError && errors.indexOf(review.shapeError) === -1) errors.push(review.shapeError);
            var prior = null;
            for (var i = 0; i < appState.reviews.length; i++) {
                var r = appState.reviews[i];
                if (r !== review && r.title === review.title && r.operatorRuling && r.operatorRuling.checks) { prior = r; break; }
            }
            var regressions = [];
            if (prior) {
                var priorPass = {};
                prior.operatorRuling.checks.forEach(function (c) { if (c.pass) priorPass[c.id] = c.label; });
                validation.checks.forEach(function (c) { if (!c.pass && priorPass[c.id]) regressions.push('REGRESSION: "' + c.label + '" passed in the prior delivery and fails now.'); });
            }
            regressions.forEach(function (e) { errors.push(e); });
            var pass = validation.ok && errors.length === 0 && review.verified !== false;
            if (!pass && review.verified === false && !(review.checkErrors && review.checkErrors.length)) errors.push('Verification failed (HAS ERRORS) with no clean evidence.');
            review.verified = pass;
            review.checkErrors = pass ? [] : errors;
            /* Approval Chair routing (Billy Dec 15): an Operator-passed
               artifact bundle that requires Director approval stays
               PENDING in Decisions with score/ZIP evidence — Operator
               approval is not Director approval, nothing auto-applies. */
            var __toChair = !!(pass && ((task && task.approvalChair) || review.approvalChair));
            review.status = pass ? (__toChair ? 'pending' : 'approved') : 'rejected';
            if (__toChair) review.approvalChair = true;
            __stampScore(review, validation.checks);
            var __sc = reviewScore(review);
            review.feedback = structuredFeedback(pass ? (__toChair ? 'APPROVED by Operator — routed to Approval Chair for Director ruling (score ' + (__sc ? __sc.passed + '/' + __sc.total + ' · ' + __sc.pct + '%' : 'n/a') + ', ZIP on delivery card; nothing applied/shipped)' : 'APPROVED by Operator (all checks passed)') : 'DENIED by Operator (HAS ERRORS)', validation.checks, pass ? [] : errors) + __deliveryEvidenceLine(review);
            if (!pass && review.escalation) review.feedback += '\n' + review.escalation;
            review.operatorRuling = { verdict: pass ? (__toChair ? 'approved-pending-director' : 'approved') : 'denied', kind: validation.kind, checks: validation.checks, regressions: regressions, feedback: review.feedback, at: new Date().toISOString() };
            /* Release law: Operator ruling advances a bundle to
               checked (or denied on recorded FAIL) at most — never
               preview approval, never Director approval. */
            try { ensureRelease(review); } catch (e) {}
            logActivity('Operator ruled "' + review.title + '": ' + (pass ? (__toChair ? 'APPROVED — Approval Chair pending Director.' : 'APPROVED — all checks passed.') : 'DENIED — ' + errors.join('; ')), pass ? 'success' : 'error');
            if (window.logFeed) logFeed('decision', 'Operator', (pass ? 'Approved: "' : 'Denied: "') + review.title + '" — ' + review.feedback, null, review.id);
            return review;
        }
        function pendingReviewLine(review) {
            if (!review) return '';
            var __st = review.status || 'pending';
            if (__st !== 'pending') {
                var __when = review.decidedAt || (review.operatorRuling && review.operatorRuling.at) || (review.watchdog && review.watchdog.at) || '';
                var __line = String(__st).toUpperCase() + (review.verified === false ? ' — HAS ERRORS' : '');
                if (__st === 'approved' && review.verified === false) __line += ' · approved despite recorded errors — see verdict';
                if (__st === 'rejected' && review.verified === true) __line += ' · denied despite clean checks — see verdict';
                if (__when) __line += ' · ruling at the time: ' + __when;
                return __line;
            }
            // Never RAN CLEAN on absence of evidence: clean requires
            // verified===true, no check errors, and no shape error.
            var errs = (review.checkErrors || []).slice();
            if (review.shapeError && errs.indexOf(review.shapeError) === -1) errs.push(review.shapeError);
            // v2.49 revalidate pending build-like content against
            // current intake: a stored verified flag from older
            // machinery must never label defective content RAN CLEAN.
            try {
                if (review.content && review.deliveryKind !== 'prose' && isBuildLikeDelivery(review.content, null)) {
                    var reval = validateBundleDelivery(review.content, '');
                    if (!reval.ok) reval.errors.forEach(function (e) { if (errs.indexOf(e) === -1) errs.push(e); });
                }
            } catch (e) {}
            if (__pyBundleNeedsExec(review.content || '') && !__pyExecEvidenceOk(review)) errs.push('Python execution gate: no passing in-browser test run recorded.');
            if (review.verified === true && !errs.length) return 'Pending review — RAN CLEAN';
            if ((review.deliveryKind !== 'prose' && isBuildLikeDelivery(review.content || '', null)) || (review.verified === false && errs.length)) {
                if (!errs.length) errs.push('Not verified — no clean evidence package; Operator ruling required before any clean claim.');
                return 'Pending review — HAS ERRORS: ' + errs.join('; ');
            }
            return 'Pending review — NOT VERIFIED (no clean evidence)';
        }
        // Operator may not announce completion/clean without an approved
        // artifact in state (realigned Step 1). Deterministic: report is
        // derived from the review record, never seat/Operator narration.
        function operatorCompletionReport(task) {
            var rev = null;
            for (var i = 0; i < appState.reviews.length; i++) { if (appState.reviews[i].title === (task && task.title)) { rev = appState.reviews[i]; break; } }
            if (!rev) return 'No delivery artifact exists in state — nothing is complete or clean.';
            if (rev.status === 'approved' && rev.verified === true) return 'Operator approved on evidence: "' + rev.title + '". ' + (rev.feedback || '');
            if (rev.status === 'rejected') return 'Operator DENIED "' + rev.title + '" — HAS ERRORS. ' + (rev.feedback || (rev.checkErrors || []).join('; '));
            return 'Delivery "' + rev.title + '" is pending with no clean evidence — not complete, not clean. ' + pendingReviewLine(rev);
        }
        window.operatorCompletionReport = operatorCompletionReport;
        window.validateBundleDelivery = validateBundleDelivery;
        window.operatorAutoRuleReview = operatorAutoRuleReview;
        window.pendingReviewLine = pendingReviewLine;
        window.structuredFeedback = structuredFeedback;
        function buildPromptForOrder(orderText) {
            var t = String(orderText || '').toLowerCase();
            if (/\b(landing page|premium website)\b/i.test(t)) return 'LANDING CONTRACT (template hijack forbidden): header project MUST be exactly landing-page, files exactly app.js, index.html, styles.css in that order, hero/menu/form/footer sections for the ordered subject only. No saved-state/auth/weather/generic app template, no README, no localStorage, no self-test output. Follow the task brief sizes/floors exactly.';
            // Checklist orders are explicit: keyword skeletons must not
            // hijack them into generic shapes (Billy Dec 15 live 6/22).
            if (/final checklist/i.test(t)) {
                /* Exact Python checklist orders (L40) keep Python shape —
                   forcing web files broke required-file scoring. */
                var __reqPy = String(orderText || '').match(/Required bundle files:\s*([A-Za-z0-9_.\/,\s-]+?)(?:\.\s|\n|$)/i);
                if (__reqPy && /\.py\b/.test(__reqPy[1])) {
                    var __files = __reqPy[1].split(',').map(function (s) { return s.trim().replace(/\.$/, ''); }).filter(Boolean);
                    var __entry = __files.filter(function (f) { return /\.py$/.test(f) && !/^test_/.test(f); })[0] || __files.filter(function (f) { return /\.py$/.test(f); })[0] || __files[0];
                    var __l40 = __files.indexOf('self_improve.py') !== -1;
                    var __contract = __l40 ? ' EXACT CONTRACT (validator law, implement genuinely): self_improve.py defines run_pipeline(), approval_template(proposal), _demo() called at end, CONFIG with human_approval_required True, apply_live_allowed False, one_shot True, locked_hash sealing locked tests, keep_if_better sandbox-only, revert_if_worse exact baseline. proposal.py defines baseline_hash(), make_proposal(), scope_ok(scope); proposal dict has patch_hash, baseline_hash, rollback_hash, metrics_before, metrics_after, pending_director_approval, auto_apply False, auto_merge False, auto_deploy False, one_shot True. apply_gate.py defines check_apply(), gated_apply() with exact denial reasons: no approval, approver must be Billy Fouts, patch hash mismatch, baseline hash mismatch, scope mismatch, timestamp required, forbidden scope; valid approval sandbox_copy_only, live_applied False, one-shot consumed. audit.py: class Audit with note() and verify(), hash-chained. test_self_improve.py actually runs checks and prints PASS plus each name: proposal packet hashes scope complete; patch hash baseline hash distinct; baseline hash deterministic; metrics improve target regression held; rollback hash exact baseline; apply denied without approval; auto approval denied; mismatched patch hash denied; mismatched baseline hash denied; mismatched scope denied; forbidden gate approval self-mod scope denied; no auto apply merge deploy loop; valid Billy approval applies sandbox copy only; one-shot second apply denied; audit hash chained verifies; then ALL TESTS RAN CLEAN. EXECUTION LAW: test_self_improve.py when actually executed must exit 0, print PASS lines and ALL TESTS RAN CLEAN, with no FAIL, KeyError, or AssertionError; use identical dict key names in every file (proposal, audit, gate, tests agree on every key). Lowercase checklist phrases must appear in working code/tests exactly as ordered, EXCEPT denial reason approver must be Billy Fouts with capital B and F exactly. Minimum genuine file lengths (chars, real code not padding): README.md 700, self_improve.py 1900, proposal.py 1300, apply_gate.py 1500, audit.py 800, test_self_improve.py 2400.' : '';
                    return 'CHECKLIST ORDER: build exactly what the Director ordered as zero-dependency Python. Implement every FINAL CHECKLIST item in working code/tests (not README alone, not a checklist comment), tests print PASS lines and ALL TESTS RAN CLEAN, none of the banned strings.' + __contract + ' FIRST line is the BUNDLE line. No preamble, nothing outside envelope. Write real content between each FILE tag and the next tag; never echo template/placeholder text. Return EXACTLY:\n<<<BUNDLE {"project":"checklist-order","language":"python","entry":"' + __entry + '"}>>>\n' + __files.map(function (f) { return '<<<FILE ' + f + '>>>'; }).join('\n') + '\n<<<END BUNDLE>>>\nKeep total under 11000 characters, small complete files, every file complete real working content, no placeholders.';
                }
                return 'CHECKLIST ORDER: build exactly what the Director ordered above as a WEB app. Keyword skeleton shapes do not apply; translate any evidence language into working JavaScript in app.js. Implement every FINAL CHECKLIST item in working code/UI/self-tests (not README alone, not a checklist comment), include in-app self-tests that run on page load, render PASS lines and ALL TESTS RAN CLEAN into visible page text, and set window.__idirectorHarness={done:true,ok:true} only when every self-test passes. Use exactly this pattern in app.js: const out=document.createElement(\'pre\');out.id=\'test-output\';document.body.appendChild(out); function pass(n){out.textContent+=\'PASS \'+n+\'\\n\';} ...after real checks... out.textContent+=\'ALL TESTS RAN CLEAN\'; window.__idirectorHarness={done:true,ok:true}; Run it immediately at script load, not on click, and include none of the banned strings. Your FIRST output line must be the BUNDLE line below. No thinking aloud, no plan, no preamble. Return EXACTLY this envelope shape, file tags exactly as shown (no path= attribute):\n<<<BUNDLE {"project":"checklist-order","language":"html","entry":"index.html"}>>>\n<<<FILE README.md>>>\nREADME_CONTENT_HERE\n<<<FILE index.html>>>\nINDEX_CONTENT_HERE\n<<<FILE styles.css>>>\nSTYLES_CONTENT_HERE\n<<<FILE app.js>>>\nAPP_CONTENT_HERE\n<<<END BUNDLE>>>\nKeep TOTAL bundle under 7000 characters: small complete files, no libraries. Replace every *_CONTENT_HERE marker with complete real content. Nothing outside the envelope. No CDN, none of the banned strings, no reasoning.';
            }
            if (window.SelfImproveFix && SelfImproveFix.isSelfImprove(t)) return SelfImproveFix.compactPrompt(orderText,'','');
            if (window.IDirectorBotFix && IDirectorBotFix.isIDirectorBot(t)) return IDirectorBotFix.compactPrompt(orderText,'','');
            if (window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(t)) return IDirectorBuildFix.compactPrompt(orderText,'','');
            if (window.DirectorCodeFix && DirectorCodeFix.isDirectorCode(t)) return DirectorCodeFix.compactPrompt(orderText,'','');
            if (window.SelfPatchFix && SelfPatchFix.isSelfPatch(t)) return SelfPatchFix.compactPrompt(orderText,'','');
            if (window.TriageFix && TriageFix.isTriage(t)) return TriageFix.compactPrompt(orderText,'','');
            if (window.DistillFix && DistillFix.isDistill(t)) return DistillFix.compactPrompt(orderText,'','');
            if (window.CanaryFix && CanaryFix.isCanary(t)) return CanaryFix.compactPrompt(orderText,'','');
            if (window.FlywheelFix && FlywheelFix.isFlywheel(t)) return FlywheelFix.compactPrompt(orderText,'','');
            if (window.PolicyFix && PolicyFix.isPolicy(t)) return PolicyFix.compactPrompt(orderText,'','');
            if (window.LoraFix && LoraFix.isLora(t)) return LoraFix.compactPrompt(orderText,'','');
            if (window.DistFix && DistFix.isDist(t)) return DistFix.compactPrompt(orderText,'','');
            if (window.TenantFix && TenantFix.isTenant(t)) return TenantFix.compactPrompt(orderText,'','');
            if (window.OptimizeFix && OptimizeFix.isOptimize(t)) return OptimizeFix.compactPrompt(orderText,'','');
            if (window.IngestFix && IngestFix.isIngest(t)) return IngestFix.compactPrompt(orderText,'','');
            if (window.WorkflowFix && WorkflowFix.isWorkflow(t)) return WorkflowFix.compactPrompt(orderText,'','');
            if (window.SandboxFix && SandboxFix.isSandbox(t)) return SandboxFix.compactPrompt(orderText,'','');
            if (window.RagFix && RagFix.isRag(t)) return RagFix.compactPrompt(orderText,'','');
            if (window.CapstoneFix && CapstoneFix.isCapstone(t)) return CapstoneFix.compactPrompt(orderText,'','');
            if (window.SafetyFix && SafetyFix.isSafety(t)) return SafetyFix.compactPrompt(orderText,'','');
            if (window.InferenceFix && InferenceFix.isInference(t)) return InferenceFix.compactPrompt(orderText,'','');
            if (window.EvalFix && EvalFix.isEval(t)) return EvalFix.compactPrompt(orderText,'','');
            if (window.ScalingFix && ScalingFix.isScaling(t)) return ScalingFix.compactPrompt(orderText,'','');
            if (window.TransformerFix && TransformerFix.isTransformer(t)) return TransformerFix.compactPrompt(orderText,'','');
            if (window.DatasetFix && DatasetFix.isDataset(t)) return DatasetFix.compactPrompt(orderText,'','');
            if (window.OfflineFix && OfflineFix.isOffline(t)) return OfflineFix.compactPrompt(orderText,'','');
            if (window.RealtimeFix && RealtimeFix.isRealtime(t)) return RealtimeFix.compactPrompt(orderText,'','');
            if (window.AuthFix && AuthFix.isAuth(t)) return AuthFix.compactPrompt(orderText,'','');
            if (window.BackendCrudFix && BackendCrudFix.isBackendCrud(t)) return BackendCrudFix.compactPrompt(orderText,'','');
            if (window.CalculatorFix && CalculatorFix.isCalculator(t)) return CalculatorFix.compactPrompt(orderText,'','');
            if (window.WeatherFix && WeatherFix.isWeather(t)) return WeatherFix.prompt(orderText);
            if (window.SavedStateFix && SavedStateFix.isSavedState(t)) return SavedStateFix.prompt(orderText);
            if (/(native (android|app)|kotlin|gradle|apk|play store|android studio|native arcore|arcore native)/.test(t) && !/webxr|browser|web page|website/.test(t)) {
                return 'Return a complete Android project BUNDLE in exactly this format, with nothing outside it:\n<<<BUNDLE {"project":"short-project-name","language":"android","entry":"app/src/main/java/com/billyfouts/idirector/MainActivity.kt"}>>>\n<<<FILE settings.gradle>>>\n(complete file)\n<<<FILE build.gradle>>>\n(complete file)\n<<<FILE gradle.properties>>>\n(complete file)\n<<<FILE app/build.gradle>>>\n(complete file: applicationId, numeric compileSdk/minSdk/targetSdk, dependencies pinned to exact versions, no + or latest)\n<<<FILE app/src/main/AndroidManifest.xml>>>\n(complete file: CAMERA permission, com.google.ar.core meta-data, launcher activity)\n<<<FILE app/src/main/java/com/billyfouts/idirector/MainActivity.kt>>>\n(complete file: native ARCore session, per-frame hit-test, tap anchor, tap response, runtime camera permission, on-screen status/errors; no WebView)\n<<<FILE app/src/main/res/values/strings.xml>>>\n(complete file)\n<<<FILE app/src/main/res/values/themes.xml>>>\n(complete file)\n<<<END BUNDLE>>>\nEvery required file must be present and complete. No stubs, no TODO, no reasoning outside the bundle, no hand-written hashes or manifest — the app computes manifest/digest and downloads a real ZIP. State the build command (gradlew assembleDebug) and APK path in a README.md file inside the bundle.';
            }
            var xrRoute = (!/landing page|premium website/.test(t) && /(idrop|augmented reality|\bar\b|camera|anchor|galaxy|android phone|immersive)/.test(t))
                ? 'PHONE AR ROUTE (web-first, Layer 1): build a WebXR web bundle for the phone browser, NOT a native Android/Kotlin project. Header exactly: <<<BUNDLE {"project":"idrop-layer1","language":"html","entry":"index.html","libraries":["three@0.187.0"],"required_files":["index.html","scene.js"]}>>> Deliver exactly index.html + scene.js (manifest contract; intake diffs declared vs delivered). index.html loads ./scene.js as a module and has a Start AR button, a status line, and a retry button. scene.js MUST copy this exact XR skeleton (fill in scene/anchor visuals around it, do not rename hitTestSource, do not invent APIs): import * as THREE from \'./lib/three.module.js\'; const renderer = new THREE.WebGLRenderer({antialias:true, preserveDrawingBuffer:true}); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType(\'local\'); let session = null, hitTestSource = null, referenceSpace = null; async function startAR(){ try { session = await navigator.xr.requestSession(\'immersive-ar\', {requiredFeatures:[\'hit-test\'], optionalFeatures:[\'local\']}); await renderer.xr.setSession(session); referenceSpace = await session.requestReferenceSpace(\'local\'); const viewerSpace = await session.requestReferenceSpace(\'viewer\'); hitTestSource = await session.requestHitTestSource({space: viewerSpace}); session.addEventListener(\'select\', onSelect); } catch (error) { if (session) { try { await session.end(); } catch (_) {} session = null; } status.textContent = String(error); retryButton.hidden = false; } } Render one frame immediately (renderer.render(scene, camera); window.__idirectorInit = true;) so the sandbox harness measures a real drawn canvas before AR starts. In the animation loop: renderer.setAnimationLoop((time, frame) => { if (frame && hitTestSource) { const hits = frame.getHitTestResults(hitTestSource); if (hits.length) { const pose = hits[0].getPose(referenceSpace); reticle.position.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z); } } renderer.render(scene, camera); }); onSelect places a stable anchor at the reticle pose that stays as the phone moves; tapping the anchored object responds. renderer.xr.getHitTestResults does not exist — never write it. No local-floor, no CDN, no import map. Set window.__idirectorInit = true only after the first real render. COPY THE SKELETON CHARACTER-FOR-CHARACTER — do not rename hitTestSource, do not restructure startAR, do not invent APIs. BEFORE YOU OUTPUT, SELF-CHECK: (1) header required_files is exactly ["index.html","scene.js"]; (2) exactly two <<<FILE blocks, index.html and scene.js; (3) scene.js contains frame.getHitTestResults(hitTestSource), requestHitTestSource, setReferenceSpaceType(\'local\'), and await session.end() in the catch; (4) the text renderer.xr.getHitTestResults appears nowhere; (5) every brace and parenthesis balances — a syntax error is an automatic denial; (6) nothing outside the <<<BUNDLE ... <<<END BUNDLE>>> envelope. A single-file delivery is refused at intake by name. '
                : '';

            var patchOnlySeed = xrRoute ? '\nPATCH-ONLY PROVEN-SKELETON WORKFLOW (the workflow that worked Dec 10, PATCH-ONLY CORRECTION 4): do NOT invent a project from scratch. Start from the exact proven skeleton bundle below, edit ONLY the marked visual/content regions, keep every file, header field, API call, and envelope line, and return the COMPLETE corrected bundle. Exact envelope example / seed (return this shape, completed for the order):\n<<<PATCH-ONLY SEED START>>>\n<<<BUNDLE {"project":"idrop-layer1","language":"html","entry":"index.html","libraries":["three@0.187.0"],"required_files":["index.html","scene.js"]}>>>\n<<<FILE index.html>>>\n<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>iDROP Layer 1</title></head><body><button id="start-ar">Start AR</button><p id="status">Ready</p><button id="retry-ar" hidden>Retry</button><script type="module" src="./scene.js"><\/script></body></html>\n<<<FILE scene.js>>>\nimport * as THREE from \'./lib/three.module.js\';\nconst status = document.getElementById(\'status\');\nconst retryButton = document.getElementById(\'retry-ar\');\nconst startButton = document.getElementById(\'start-ar\');\nconst renderer = new THREE.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});\nrenderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);\nrenderer.xr.enabled = true; renderer.xr.setReferenceSpaceType(\'local\');\nconst scene = new THREE.Scene(); scene.background = new THREE.Color(0x102040); const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.01, 20); camera.position.set(0,0,3); [0xff3333,0x33ff66,0x3366ff,0xffcc00].forEach((c,i)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(0.45,0.45,0.45),new THREE.MeshStandardMaterial({color:c}));m.position.set(-0.9+i*0.6,(i%2)?0.35:-0.35,0);scene.add(m);});\nscene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));\nconst reticle = new THREE.Mesh(new THREE.RingGeometry(0.08,0.1,32).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0x00ffcc})); reticle.visible=false; scene.add(reticle);\nlet anchor = null;\n// EDIT ONLY HERE: memory-object visuals/content for the order.\nfunction makeMemoryObject(){ return new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,0.18), new THREE.MeshStandardMaterial({color:0xffb868})); }\nlet session = null, hitTestSource = null, referenceSpace = null;\nasync function startAR(){ try { session = await navigator.xr.requestSession(\'immersive-ar\', {requiredFeatures:[\'hit-test\'], optionalFeatures:[\'local\']}); await renderer.xr.setSession(session); referenceSpace = await session.requestReferenceSpace(\'local\'); const viewerSpace = await session.requestReferenceSpace(\'viewer\'); hitTestSource = await session.requestHitTestSource({space: viewerSpace}); session.addEventListener(\'select\', onSelect); status.textContent=\'AR started — tap a real surface.\'; retryButton.hidden=true; } catch (error) { if (session) { try { await session.end(); } catch (_) {} session = null; } status.textContent = String(error); retryButton.hidden = false; } }\nfunction onSelect(){ if (!reticle.visible) return; if (!anchor) { anchor = makeMemoryObject(); scene.add(anchor); } anchor.position.copy(reticle.position); anchor.userData.placed = true; status.textContent=\'Memory anchored here.\'; }\nstartButton.addEventListener(\'click\', startAR); retryButton.addEventListener(\'click\', startAR);\nrenderer.render(scene, camera); window.__idirectorInit = true;\nrenderer.setAnimationLoop((time, frame) => { if (frame && hitTestSource) { const hits = frame.getHitTestResults(hitTestSource); if (hits.length) { const pose = hits[0].getPose(referenceSpace); reticle.visible=true; reticle.position.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z); } } renderer.render(scene, camera); });\n<<<END BUNDLE>>>\n<<<PATCH-ONLY SEED END>>>\nPATCH-ONLY RULES: (1) both <<<FILE index.html>>> and <<<FILE scene.js>>> blocks must be present as actual bundle files; mentioning a filename in prose is a denial. (2) Edit the seed; do not restructure startAR, rename hitTestSource, or invent APIs. (3) Nothing outside the envelope. (4) On any retry/patch round, the prior delivery is handed back verbatim — edit THAT complete artifact and return it complete.\n' : '\nPATCH-ONLY WORKFLOW: start from the exact envelope example in this prompt, edit the complete artifact, and on retry edit the prior delivery handed back verbatim. Return the complete bundle, never prose, a diff, or a filename mention.\n';
            return xrRoute + patchOnlySeed + 'Return a source-only project BUNDLE in exactly this format, with nothing outside it:\n<<<BUNDLE {"project":"short-project-name","language":"html","entry":"index.html"}>>>\n<<<FILE index.html>>>\n(the complete entry file)\n<<<FILE path/of/other-file.ext>>> (repeat this block for every other source file the project needs)\n(the complete contents of that file)\n<<<END BUNDLE>>>\nThe header names the project, its language, and its entry point. A single file without the bundle envelope is refused. ' + ASSEMBLY_SOURCE_RULE + ' No CDN, no local-floor, no reasoning outside the bundle.';
        }
        window.buildPromptForOrder = buildPromptForOrder;
        // Sandbox test-copy transform: rewrite relative references between
        // bundle files to data: URLs so the assembled entry can run inside
        // an opaque-origin sandboxed iframe (blob URLs do not load there;
        // data-URL modules do). Only the test copy is transformed — the
        // manifest/digest stay over the original assembled bytes.
        function resolveBundleRef(fromPath, spec) {
            if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(spec) || /^[a-z][a-z0-9+.-]*:/i.test(spec) || spec.charAt(0) === '#') return null;
            var dir = fromPath.indexOf('/') !== -1 ? fromPath.slice(0, fromPath.lastIndexOf('/')).split('/') : [];
            var parts = spec.split('/');
            for (var i = 0; i < parts.length; i++) {
                if (parts[i] === '' || parts[i] === '.') continue;
                if (parts[i] === '..') { if (!dir.length) return '__ESCAPES_BUNDLE__'; dir.pop(); }
                else dir.push(parts[i]);
            }
            return dir.join('/');
        }
        function base64OfBytes(bytes) {
            var bin = '', CH = 32768;
            for (var i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
            return btoa(bin);
        }
        function base64OfText(text) { return base64OfBytes(new TextEncoder().encode(text)); }
        function fileBytesOf(fl) { return fl.bytes instanceof Uint8Array ? fl.bytes : new TextEncoder().encode(fl.content); }
        function fileTextOf(fl) { return typeof fl.content === 'string' ? fl.content : new TextDecoder('utf-8', { fatal: true }).decode(fl.bytes); }
        function buildSandboxEntryHtml(asm) {
            var byPath = {};
            asm.files.forEach(function (fl) { byPath[fl.path] = fl; });
            var entryFile = byPath[asm.entry];
            if (!entryFile) throw new Error('entry "' + asm.entry + '" missing from assembled bundle');
            var memo = {}, inStack = {};
            function mimeFor(path) {
                if (/\.m?js$/i.test(path)) return 'text/javascript';
                if (/\.css$/i.test(path)) return 'text/css';
                if (/\.html?$/i.test(path)) return 'text/html';
                if (/\.json$/i.test(path)) return 'application/json';
                if (/\.svg$/i.test(path)) return 'image/svg+xml';
                if (/\.png$/i.test(path)) return 'image/png';
                if (/\.jpe?g$/i.test(path)) return 'image/jpeg';
                if (/\.ico$/i.test(path)) return 'image/x-icon';
                if (/\.wasm$/i.test(path)) return 'application/wasm';
                return 'text/plain';
            }
            function rewriteImports(code, fromPath) {
                return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']+)\2/g, function (whole, pre, quote, spec) {
                    var target = resolveBundleRef(fromPath, spec);
                    if (!target || !byPath[target]) throw new Error(fromPath + ' imports "' + spec + '", which is not a file in the assembled bundle');
                    return pre + quote + dataUrlFor(target) + quote;
                });
            }
            function dataUrlFor(path) {
                if (memo[path]) return memo[path];
                if (inStack[path]) throw new Error('circular bundle import involving ' + path + ' cannot be inlined for the sandbox run');
                inStack[path] = true;
                var fl = byPath[path];
                var url;
                if (/\.(?:png|jpe?g|ico|wasm)$/i.test(path) && fl.bytes instanceof Uint8Array) {
                    url = 'data:' + mimeFor(path) + ';base64,' + base64OfBytes(fl.bytes);
                } else {
                    var content = /\.m?js$/i.test(path) ? rewriteImports(fileTextOf(fl), path) : fileTextOf(fl);
                    url = 'data:' + mimeFor(path) + ';base64,' + base64OfText(content);
                }
                inStack[path] = false;
                memo[path] = url;
                return url;
            }
            var html = fileTextOf(entryFile);
            html = html.replace(/\b(src|href)\s*=\s*(["'])([^"']+)\2/gi, function (whole, attr, quote, spec) {
                var target = resolveBundleRef(asm.entry, spec);
                if (!target) return whole;
                if (target === '__ESCAPES_BUNDLE__' || !byPath[target]) {
                    if (/^\.{1,2}\//.test(spec)) throw new Error('entry references "' + spec + '", which is not a file in the assembled bundle');
                    return whole;
                }
                return attr + '=' + quote + dataUrlFor(target) + quote;
            });
            html = rewriteImports(html, asm.entry);
            return html;
        }
        window.buildSandboxEntryHtml = buildSandboxEntryHtml;
        // Stored-ZIP writer (no dependency): manifest.json + assembled files.
        var CRC_TABLE = null;
        function crc32(bytes) {
            if (!CRC_TABLE) {
                CRC_TABLE = [];
                for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); CRC_TABLE[n] = c >>> 0; }
            }
            var crc = 0xffffffff;
            for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
            return (crc ^ 0xffffffff) >>> 0;
        }
        function buildBundleZip(asm) {
            // Central ZIP choke point (delivery download, team export,
            // selftest): manifest + every file, text or bytes, is
            // secret-scanned and path-checked before any ZIP exists.
            // Fail closed when the scanner is unavailable.
            var __scan = (typeof window !== 'undefined') ? window.__idirectorContainsSecret : null;
            if (typeof __scan !== 'function') throw new Error('secret scan unavailable, so nothing was downloaded. Reload and try again.');
            var __bad = [{ path: 'manifest.json', content: asm.manifestText }].concat(asm.files || []).find(function (en) {
                var text = en.content;
                if (text == null && en.bytes instanceof Uint8Array) { try { text = new TextDecoder().decode(en.bytes); } catch (e) { text = ''; } }
                var p = en.path || '';
                return (/(^|\/)[^/]*\.env(\.[^/]+)?$/i.test(p) && !/\.(example|sample|template)$/i.test(p)) ||
                    /(^|\/)(\.envrc|id_rsa|id_ed25519|[^/]+\.(pem|key|p12|pfx))$/i.test(p) ||
                    /(^|\/)\.\.(\/|$)/.test(p) || /^\//.test(p) || /\\/.test(p) || __scan(text || '');
            });
            if (__bad) throw new Error((__bad.path || 'a file') + ' looks like it contains a secret, so nothing was downloaded. Remove it and deliver again.');
            var encoder = new TextEncoder();
            var entries = [{ path: 'manifest.json', content: asm.manifestText }].concat(
                asm.files.slice().sort(function (x, y) { return x.path < y.path ? -1 : (x.path > y.path ? 1 : 0); })
            );
            var chunks = [], central = [], offset = 0;
            entries.forEach(function (entry) {
                var nameBytes = encoder.encode(entry.path);
                var data = entry.bytes instanceof Uint8Array ? entry.bytes : encoder.encode(entry.content);
                var crc = crc32(data);
                var local = new DataView(new ArrayBuffer(30));
                local.setUint32(0, 0x04034b50, true);
                local.setUint16(4, 20, true);
                local.setUint16(6, 0x0800, true);
                local.setUint16(8, 0, true);
                local.setUint16(10, 0, true);
                local.setUint16(12, 0x21, true);
                local.setUint32(14, crc, true);
                local.setUint32(18, data.length, true);
                local.setUint32(22, data.length, true);
                local.setUint16(26, nameBytes.length, true);
                local.setUint16(28, 0, true);
                chunks.push(new Uint8Array(local.buffer), nameBytes, data);
                var cen = new DataView(new ArrayBuffer(46));
                cen.setUint32(0, 0x02014b50, true);
                cen.setUint16(4, 20, true);
                cen.setUint16(6, 20, true);
                cen.setUint16(8, 0x0800, true);
                cen.setUint16(10, 0, true);
                cen.setUint16(12, 0, true);
                cen.setUint16(14, 0x21, true);
                cen.setUint32(16, crc, true);
                cen.setUint32(20, data.length, true);
                cen.setUint32(24, data.length, true);
                cen.setUint16(28, nameBytes.length, true);
                cen.setUint32(42, offset, true);
                central.push(new Uint8Array(cen.buffer), nameBytes);
                offset += 30 + nameBytes.length + data.length;
            });
            var centralSize = central.reduce(function (sum, c) { return sum + c.length; }, 0);
            var end = new DataView(new ArrayBuffer(22));
            end.setUint32(0, 0x06054b50, true);
            end.setUint16(8, entries.length, true);
            end.setUint16(10, entries.length, true);
            end.setUint32(12, centralSize, true);
            end.setUint32(16, offset, true);
            return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
        }
        window.buildBundleZip = buildBundleZip;
        function checkDeliveryHtml(content) {
            var errors = [];
            if (!content) { errors.push('Empty delivery.'); return { ok: false, errors: errors }; }
            var bundle = parseBundle(content);
            if (!bundle) { errors.push(BUNDLE_SHAPE_ERROR); return { ok: false, errors: errors }; }
            var entryContent = '';
            for (var bi = 0; bi < bundle.files.length; bi++) { if (bundle.files[bi].path === bundle.entry) entryContent = bundle.files[bi].content; }
            var isHtmlEntry = /\.html?$/i.test(bundle.entry) || entryContent.indexOf('<') !== -1;
            if (!isHtmlEntry) return { ok: errors.length === 0, errors: errors };
            if (entryContent.indexOf('```') !== -1) errors.push('Markdown code fences left in the delivery.');
            var openScripts = (entryContent.match(/<script/gi) || []).length;
            var closeScripts = (entryContent.match(/<\/script>/gi) || []).length;
            if (openScripts !== closeScripts) errors.push('Unbalanced <script> tags (' + openScripts + ' open, ' + closeScripts + ' closed).');
            if (entryContent.toLowerCase().indexOf('</html>') === -1) errors.push('Missing closing </html> tag.');
            var body = entryContent.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            if (body.length < 20) errors.push('The delivery has almost no visible content.');
            return { ok: errors.length === 0, errors: errors };
        }
        // evaluateRunEvidence (v2.31 — Grading Where the Work Happens): the
        // pure verdict over one run's measured evidence. verifyDelivery calls
        // it with the merged measurements; it is exposed on window so the
        // grading bar can be driven and audited directly. A build delivery
        // verifies only when the run reported back, finished loading, and
        // captured no runtime errors, AND produced measured rendered output:
        // canvas pixel evidence when the page has a canvas (rendered text
        // cannot rescue a blank canvas), rendered-DOM evidence otherwise.
        function evaluateRunEvidence(ev) {
            var errors = [];
            if (!ev || !ev.reportedBack) {
                errors.push('The file did not report back from the sandbox.');
                if (ev && ev.runtimeErrors) { for (var ri0 = 0; ri0 < ev.runtimeErrors.length; ri0++) errors.push(ev.runtimeErrors[ri0]); }
                return { ok: false, errors: errors, basis: 'none' };
            }
            if (!ev.loadFired) errors.push('The file never finished loading in the sandbox.');
            var rtErrs = ev.runtimeErrors || [];
            for (var ri1 = 0; ri1 < rtErrs.length; ri1++) errors.push(rtErrs[ri1]);
            var canvases = ev.canvases || [];
            var basis;
            if (canvases.length > 0) {
                basis = 'canvas';
                var sampleable = [];
                for (var ci = 0; ci < canvases.length; ci++) { if (!canvases[ci].tainted) sampleable.push(canvases[ci]); }
                if (sampleable.length === 0) {
                    errors.push('A canvas was present but could not be sampled (tainted by cross-origin content or zero-size), so its drawing could not be verified. Draw from content carried inside the bundle.');
                } else {
                    var anyPass = false, best = sampleable[0];
                    for (var cj = 0; cj < sampleable.length; cj++) {
                        var cv = sampleable[cj];
                        if ((cv.drawnPct || 0) > (best.drawnPct || 0)) best = cv;
                        if ((cv.drawnPct || 0) >= 1 && (cv.colors || 0) >= 4 && (cv.regions || 0) >= 2) anyPass = true;
                    }
                    if (!anyPass) {
                        if (ev.init && ev.init.flag) errors.push('Init flag window.__idirectorInit was set but canvas pixel evidence does not prove a real render — the flag is never proof alone.');
                        if ((best.drawnPct || 0) <= 0) errors.push('The page ran without errors but drew nothing: canvas sampled 0.0% drawn pixels (need at least 1%). A canvas delivery must actually draw.');
                        else errors.push('The canvas drew too little to verify: ' + (Math.round(best.drawnPct * 10) / 10) + '% drawn pixels, ' + (best.colors || 0) + ' colors, ' + (best.regions || 0) + ' of 9 regions (need at least 1%, 4 colors, 2 regions).');
                    }
                }
            } else {
                basis = 'dom';
                var dom = ev.dom || { bodyChildren: 0, visibleTextChars: 0 };
                if ((dom.bodyChildren || 0) === 0) errors.push('The file rendered an empty page.');
                else if ((dom.visibleTextChars || 0) < 20) errors.push('The rendered page shows almost no visible content (' + (dom.visibleTextChars || 0) + ' visible characters measured after the run).');
            }
            if (ev.harnessRequired) {
                basis = 'harness+' + basis;
                var harness = ev.harness || null;
                var outputText = String(ev.outputText || '');
                if (!harness || harness.done !== true) {
                    errors.push('Async harness did not complete in the sandbox (window.__idirectorHarness done !== true) — fail closed; PASS strings in source are not output evidence.');
                } else if (harness.ok !== true) {
                    errors.push('Async harness completed but reported failure (ok !== true) — denied, never false-clean.');
                }
                if (/^FAIL /m.test(outputText) || /TESTS FAILED/.test(outputText))
                    errors.push('Rendered self-test output contains FAIL/TESTS FAILED — denied.');
                (ev.requiredOutputLines || ['ALL TESTS RAN CLEAN']).forEach(function (line) {
                    if (outputText.indexOf(line) === -1)
                        errors.push('Rendered output missing required line verbatim: "' + line + '" (source presence does not count).');
                });
            }
            return { ok: errors.length === 0, errors: errors, basis: basis };
        }
        window.evaluateRunEvidence = evaluateRunEvidence;
        // mergeRunEvidence: fold the probe's measurements into one evidence
        // object, keeping the BETTER measurement per metric (a page that
        // draws late is graded on its drawn state, not its first blank
        // frame). Runtime errors are not best-of: every captured error
        // counts, from run start to the final measurement.
        function mergeRunEvidence(measurements, runtimeErrors) {
            var merged = { reportedBack: measurements.length > 0, loadFired: false, runtimeErrors: runtimeErrors.slice(), dom: { bodyChildren: 0, visibleTextChars: 0 }, canvases: [], init: { flag: false, canvasCount: 0 }, harness: null, outputText: '' };
            measurements.forEach(function (m) {
                if (!m) return;
                if (m.loadFired) merged.loadFired = true;
                if (m.init) { if (m.init.flag) merged.init.flag = true; merged.init.canvasCount = Math.max(merged.init.canvasCount, m.init.canvasCount || 0); }
                if (m.dom) {
                    merged.dom.bodyChildren = Math.max(merged.dom.bodyChildren, m.dom.bodyChildren || 0);
                    merged.dom.visibleTextChars = Math.max(merged.dom.visibleTextChars, m.dom.visibleTextChars || 0);
                }
                if (m.harness && (!merged.harness || m.harness.done || !merged.harness.done)) merged.harness = m.harness;
                if (m.outputText && String(m.outputText).length > merged.outputText.length) merged.outputText = String(m.outputText);
                (m.canvases || []).forEach(function (c, idx) {
                    var cur = merged.canvases[idx];
                    if (!cur) { merged.canvases[idx] = c.tainted ? { w: c.w || 0, h: c.h || 0, tainted: true } : { w: c.w || 0, h: c.h || 0, drawnPct: c.drawnPct || 0, colors: c.colors || 0, lumStd: c.lumStd || 0, regions: c.regions || 0, tainted: false }; return; }
                    if (c.tainted) return;
                    if (cur.tainted) { merged.canvases[idx] = { w: c.w || 0, h: c.h || 0, drawnPct: c.drawnPct || 0, colors: c.colors || 0, lumStd: c.lumStd || 0, regions: c.regions || 0, tainted: false }; return; }
                    cur.drawnPct = Math.max(cur.drawnPct, c.drawnPct || 0);
                    cur.colors = Math.max(cur.colors, c.colors || 0);
                    cur.lumStd = Math.max(cur.lumStd, c.lumStd || 0);
                    cur.regions = Math.max(cur.regions, c.regions || 0);
                });
            });
            return merged;
        }

        /* exec1 (b20261212-exec1, Billy Fouts order: no room for an
           honest caveat): Python approval requires EXECUTION. Static
           string checks alone never approve a Python bundle. The
           bundle's test_*.py files run in an isolated Web Worker
           (no DOM, no localStorage, no keys) under Pyodide 0.27.7
           from CDN; network is disabled in the Worker after the
           runtime (and numpy, when imported) loads. Fail, timeout,
           missing test file, or no run at all = DENIED. */
        var __PYODIDE_INDEX = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
        var __pyExecCache = {};
        function __pyBundleNeedsExec(content) {
            var b = parseBundle(content || '');
            return !!(b && b.files.some(function (fl) { return /\.py$/i.test(fl.path); }));
        }
        function __pyExecEvidenceOk(review) {
            var pe = review && review.runEvidence && review.runEvidence.pythonExec;
            return !!(pe && pe.ran === true && pe.ok === true);
        }
        function __pyExecVerdict(run) {
            var errors = [], passCount = 0;
            if (!run || run.ran !== true) {
                errors.push('Python execution gate: tests did not run' + (run && run.timedOut ? ' (timed out)' : '') + (run && run.error ? ' — ' + run.error : '') + '. Static checks alone never approve Python; denied.');
                return { ok: false, errors: errors, passCount: 0 };
            }
            if (!run.tests || !run.tests.length) {
                errors.push('Python execution gate: no test_*.py file in bundle — nothing executed; denied.');
                return { ok: false, errors: errors, passCount: 0 };
            }
            run.tests.forEach(function (t) {
                var out = String(t.stdout || '');
                passCount += (out.match(/^PASS /gm) || []).length;
                if (t.exitCode !== 0) errors.push('Python execution gate: ' + t.path + ' exited ' + t.exitCode + (t.error ? ' — ' + String(t.error).split('\n').slice(-3).join(' ') : '') + '; denied.');
                if (/^FAIL /m.test(out) || /TESTS FAILED/.test(out)) errors.push('Python execution gate: ' + t.path + ' reported FAIL; denied.');
                if (out.indexOf('ALL TESTS RAN CLEAN') === -1) errors.push('Python execution gate: ' + t.path + ' output missing ALL TESTS RAN CLEAN; denied.');
            });
            if (passCount < 1) errors.push('Python execution gate: zero PASS lines in executed output; denied.');
            return { ok: errors.length === 0, errors: errors, passCount: passCount };
        }
        function __contributionFor(task, content) {
            var b = parseBundle(content || '');
            var all = b ? b.files.map(function (fl) { return fl.path; }).sort() : [];
            var cf = task && task.chunkFallback;
            if (cf && cf.seedGateFallback) {
                return { source: 'seed-gate-fallback', filesFromSeat: [], filesFromSeed: all, seedGateFallback: true, reason: cf.reason || '', at: new Date().toISOString() };
            }
            if (cf && (cf.filesFromSeat || cf.filesFromSeed)) {
                return { source: 'chunked', filesFromSeat: (cf.filesFromSeat || []).slice().sort(), filesFromSeed: (cf.filesFromSeed || []).slice().sort(), seedGateFallback: false, reason: cf.reason || '', at: cf.at || new Date().toISOString() };
            }
            return { source: 'single-call', filesFromSeat: all, filesFromSeed: [], seedGateFallback: false, at: new Date().toISOString() };
        }
        function __deliveryEvidenceLine(review) {
            var parts = [];
            var c = review && review.contribution;
            if (c) parts.push('Contribution (' + c.source + '): filesFromSeat [' + (c.filesFromSeat || []).join(', ') + '] filesFromSeed [' + (c.filesFromSeed || []).join(', ') + ']' + (c.seedGateFallback ? ' seedGateFallback=true' : ''));
            var pe = review && review.runEvidence && review.runEvidence.pythonExec;
            if (pe) parts.push('Python execution: ' + (pe.ok ? 'PASS' : 'DENIED') + ' — ' + (pe.passCount || 0) + ' PASS lines from ' + ((pe.tests || []).map(function (t) { return t.path; }).join(', ') || 'no test file') + ' via ' + (pe.engine || 'pyodide-worker') + (pe.ranAt ? ' at ' + pe.ranAt : ''));
            return parts.length ? '\n' + parts.join('\n') : '';
        }
        var __PY_EXEC_HARNESS = [
            'import json, os, sys, io, runpy, traceback, contextlib, shutil',
            'files = json.loads(__files_json); tests = json.loads(__tests_json); results = []',
            'for idx, test in enumerate(tests):',
            '    root = "/tmp/idirector-exec-%d" % idx',
            '    shutil.rmtree(root, ignore_errors=True); os.makedirs(root)',
            '    for f in files:',
            '        p = os.path.join(root, f["path"]); d = os.path.dirname(p)',
            '        if d: os.makedirs(d, exist_ok=True)',
            '        with open(p, "w", encoding="utf-8") as fh: fh.write(f["content"])',
            '    mods = {os.path.splitext(os.path.basename(f["path"]))[0] for f in files if f["path"].endswith(".py")}',
            '    for m in list(sys.modules):',
            '        if m.split(".")[0] in mods: del sys.modules[m]',
            '    out_io, err_io, code, err = io.StringIO(), io.StringIO(), 0, ""',
            '    old_cwd, old_path = os.getcwd(), list(sys.path)',
            '    os.chdir(root); sys.path.insert(0, root)',
            '    td = os.path.dirname(os.path.join(root, test))',
            '    if td not in sys.path: sys.path.insert(0, td)',
            '    try:',
            '        with contextlib.redirect_stdout(out_io), contextlib.redirect_stderr(err_io):',
            '            runpy.run_path(os.path.join(root, test), run_name="__main__")',
            '    except SystemExit as e:',
            '        code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)',
            '        if isinstance(e.code, str): err_io.write(e.code)',
            '    except BaseException:',
            '        code = 1; err = traceback.format_exc()',
            '    finally:',
            '        os.chdir(old_cwd); sys.path[:] = old_path',
            '    results.append({"path": test, "exitCode": code, "stdout": out_io.getvalue()[-20000:], "stderr": err_io.getvalue()[-4000:], "error": err[-4000:]})',
            '__result_json = json.dumps(results)'
        ].join('\n');
        function __pyExecWorkerSrc() {
            return 'importScripts(' + JSON.stringify(__PYODIDE_INDEX + 'pyodide.js') + ');\n'
                + 'var HARNESS = ' + JSON.stringify(__PY_EXEC_HARNESS) + ';\n'
                + 'self.onmessage = async function (e) {\n'
                + '  try {\n'
                + '    var py = await loadPyodide({ indexURL: ' + JSON.stringify(__PYODIDE_INDEX) + ' });\n'
                + '    if (e.data.needsNumpy) await py.loadPackage("numpy");\n'
                + '    self.fetch = function () { return Promise.reject(new Error("network disabled in Python execution gate")); };\n'
                + '    self.XMLHttpRequest = undefined; self.WebSocket = undefined;\n'
                + '    py.globals.set("__files_json", JSON.stringify(e.data.files));\n'
                + '    py.globals.set("__tests_json", JSON.stringify(e.data.tests));\n'
                + '    var out = await py.runPythonAsync(HARNESS + "\\n__result_json");\n'
                + '    self.postMessage({ ok: true, tests: JSON.parse(out) });\n'
                + '  } catch (err) { self.postMessage({ ok: false, error: String((err && err.stack) || err) }); }\n'
                + '};\n';
        }
        var __pyExecActive = 0, __pyExecQueue = [];
        function __pyExecAcquire() { return new Promise(function (res) { if (__pyExecActive < 2) { __pyExecActive++; res(); } else __pyExecQueue.push(res); }); }
        function __pyExecRelease() { var n = __pyExecQueue.shift(); if (n) n(); else __pyExecActive = Math.max(0, __pyExecActive - 1); }
        async function __runPythonTestsInBrowser(files, opts) {
            await __pyExecAcquire();
            try { return await __runPythonTestsInBrowserInner(files, opts); } finally { __pyExecRelease(); }
        }
        function __runPythonTestsInBrowserInner(files, opts) {
            opts = opts || {};
            var tests = (files || []).filter(function (fl) { return /(^|\/)test_[^\/]+\.py$/i.test(fl.path); }).map(function (fl) { return fl.path; }).sort();
            if (!tests.length) return Promise.resolve({ ran: false, tests: [], error: 'no test_*.py file in bundle' });
            var cacheKey = opts.cacheKey || null;
            if (cacheKey && __pyExecCache[cacheKey]) return __pyExecCache[cacheKey];
            var timeoutMs = opts.timeoutMs || 240000;
            var needsNumpy = (files || []).some(function (fl) { return /\.py$/i.test(fl.path) && /(^|\n)\s*(import\s+numpy|from\s+numpy)/.test(fl.content); });
            var started = Date.now();
            var promise = new Promise(function (resolve) {
                var done = false, worker = null, url = null;
                function finish(result) {
                    if (done) return; done = true;
                    clearTimeout(timer);
                    try { if (worker) worker.terminate(); } catch (e) {}
                    try { if (url) URL.revokeObjectURL(url); } catch (e) {}
                    result.durationMs = Date.now() - started;
                    resolve(result);
                }
                var timer = setTimeout(function () { finish({ ran: false, timedOut: true, tests: [], error: 'Python execution timed out after ' + timeoutMs + 'ms' }); }, timeoutMs);
                try {
                    url = URL.createObjectURL(new Blob([__pyExecWorkerSrc()], { type: 'text/javascript' }));
                    worker = new Worker(url);
                } catch (e) { finish({ ran: false, tests: [], error: 'could not start Python execution worker: ' + (e && e.message ? e.message : e) }); return; }
                worker.onmessage = function (ev) {
                    var d = ev.data || {};
                    if (d.ok) finish({ ran: true, tests: d.tests || [] });
                    else finish({ ran: false, tests: [], error: d.error || 'Python execution worker failed' });
                };
                worker.onerror = function (ev) { finish({ ran: false, tests: [], error: 'Python execution worker error: ' + (ev && ev.message ? ev.message : 'unknown') }); };
                worker.postMessage({ files: (files || []).map(function (fl) { return { path: fl.path, content: fl.content }; }), tests: tests, needsNumpy: needsNumpy });
            });
            if (cacheKey) __pyExecCache[cacheKey] = promise;
            return promise;
        }
        async function __pyExecGate(content, asm, validation, label) {
            if (!validation.ok) {
                return { ok: false, errors: validation.errors, assembly: asm.record, validation: validation,
                    evidence: { basis: label + ' — static gate failed; Python execution not run; denied (static checks alone never approve Python)',
                        pythonExec: { ran: false, ok: false, passCount: 0, tests: [], errors: validation.errors, engine: 'pyodide-0.27.7-worker', ranAt: new Date().toISOString() } } };
            }
            var run = await __runPythonTestsInBrowser(asm.files, { cacheKey: asm.record && asm.record.digest });
            var verdict = __pyExecVerdict(run);
            var pe = { ran: run.ran === true, ok: verdict.ok, passCount: verdict.passCount, tests: run.tests || [],
                errors: verdict.errors, engine: 'pyodide-0.27.7-worker', durationMs: run.durationMs || null,
                timedOut: !!run.timedOut, ranAt: new Date().toISOString() };
            return { ok: verdict.ok, errors: verdict.errors, assembly: asm.record, validation: validation,
                evidence: { basis: label + ' + in-browser Python execution gate (Pyodide 0.27.7 isolated Worker, network disabled): '
                    + (verdict.ok ? verdict.passCount + ' PASS lines, ALL TESTS RAN CLEAN, exit 0' : 'DENIED — ' + verdict.errors.join('; ')),
                    pythonExec: pe } };
        }
        window.__pyBundleNeedsExec = __pyBundleNeedsExec;
        window.__pyExecEvidenceOk = __pyExecEvidenceOk;
        window.__pyExecVerdict = __pyExecVerdict;
        window.__contributionFor = __contributionFor;
        window.__runPythonTestsInBrowser = __runPythonTestsInBrowser;
        window.__pyExecGate = __pyExecGate;
        window.__PY_EXEC_HARNESS = __PY_EXEC_HARNESS;

        // verifyDelivery: assemble first (pinned libraries inserted
        // mechanically, manifest computed by the app), static-check the
        // assembled entry, then run the ASSEMBLED bundle in a hidden
        // sandboxed iframe and report real runtime errors from the run.
        async function verifyDelivery(content, preAssembled, orderText) {
            var asm = preAssembled || await assembleDelivery(content, orderText);
            if (!asm.ok && /FINAL CHECKLIST/i.test(String(orderText || ''))) asm = await assembleDelivery(content, orderText);
            if (!asm.ok) return { ok: false, errors: asm.errors, assembly: asm.record || null, assemblyError: asm.errors[0] || null };
            /* Exact checklist-Python orders validate against the
               Director's exact order (same text Operator scores),
               then execute. Synthetic skeleton routes below are for
               ladder orders without a FINAL CHECKLIST. */
            if (/FINAL CHECKLIST/i.test(String(orderText || '')) && asm.files && asm.files.some(function (fl) { return /\.py$/i.test(fl.path); })) { var cv2 = validateBundleDelivery(content, orderText); return await __pyExecGate(content, asm, cv2, 'Exact checklist Python validation + execution gate'); }
            if (bundleKindOf(asm) === 'android') { var av = validateBundleDelivery(content); return { ok: av.ok, errors: av.errors, assembly: asm.record, evidence: { basis: 'static Android bundle validation only; browser cannot compile Kotlin or run ARCore — device run decides', ranAt: new Date().toISOString() }, validation: av }; }
            if (asm.entry === 'optimize.py' && window.OptimizeFix) { var ov = validateBundleDelivery(content, 'test ladder level 20\b eval-gated prompt retrieval optimization held-out no leakage contamination safety exact rollback'); return await __pyExecGate(content, asm, ov, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'ingest.py' && window.IngestFix) { var iv = validateBundleDelivery(content, 'test ladder level 19\b multimodal document ingestion page bbox provenance exact tables abstention unsupported'); return await __pyExecGate(content, asm, iv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'workflow.py' && window.WorkflowFix) { var wv = validateBundleDelivery(content, 'test ladder level 18\b workflow engine idempotency persisted retries crash resume reverse compensation balanced ledger'); return await __pyExecGate(content, asm, wv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'agent.py' && window.SandboxFix) { var sv = validateBundleDelivery(content, 'test ladder level 17\b sandboxed tool-calling agent allowlisted typed tools permissions audit hash-chain no shell no network'); return await __pyExecGate(content, asm, sv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'answer.py' && window.RagFix) { var rv = validateBundleDelivery(content, 'test ladder level 16\b grounded rag retrieval augmented exact citations abstention no network'); return await __pyExecGate(content, asm, rv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'pipeline.py' && window.CapstoneFix) { var cv = validateBundleDelivery(content, 'test ladder level 15\b own large language model end to end capstone compute budget dataset tokenizer pretraining checkpoints evaluation safety serving'); return await __pyExecGate(content, asm, cv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'sft.py' && window.SafetyFix) { var sv = validateBundleDelivery(content, 'test ladder level 14\b alignment safety instruction tuning refusal red-team model card'); return await __pyExecGate(content, asm, sv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'self_improve.py' && window.SelfImproveFix && /test_self_improve\.py/.test(content)) { var siv = validateBundleDelivery(content, 'test ladder level 30\b human-approved self-recursive improvement self-improve proposal apply gate Billy Fouts approval patch hash baseline hash scope no live apply'); return await __pyExecGate(content, asm, siv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'idirector_bot.py' && window.IDirectorBotFix && /test_idirector_bot\.py/.test(content)) { var ibotv = validateBundleDelivery(content, 'test 6 idirectorbot cited research bot citations abstention prompt injection denied Billy Fouts'); return await __pyExecGate(content, asm, ibotv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'idirector_build.py' && window.IDirectorBuildFix && /test_idirector_build\.py/.test(content)) { var ibv = validateBundleDelivery(content, 'test 2 idirectorbuild browser full-stack app builder auth rbac crud persistence sql injection denied Billy Fouts'); return await __pyExecGate(content, asm, ibv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'director_code.py' && window.DirectorCodeFix && /test_director_code\.py/.test(content)) { var siv = validateBundleDelivery(content, 'test 1 directorcode terminal-native repository agent unified diff injection denied exit 42 budget report Billy Fouts'); return await __pyExecGate(content, asm, siv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'self_patch.py' && window.SelfPatchFix && /test_self_patch\.py/.test(content)) { var spv = validateBundleDelivery(content, 'test ladder level 29\b sandbox self-patch bench approval packet human approval rollback baseline'); return await __pyExecGate(content, asm, spv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'triage.py' && window.TriageFix && /test_triage\.py/.test(content)) { var trv = validateBundleDelivery(content, 'test ladder level 28\b failure triage patch candidate root cause sandbox only live hash unchanged exact rollback audit'); return await __pyExecGate(content, asm, trv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'distill.py' && window.DistillFix && /test_distill\.py/.test(content)) { var dsv = validateBundleDelivery(content, 'test ladder level 27\b distillation compression teacher student soft labels heldout quality retention no leakage latency exact rollback'); return await __pyExecGate(content, asm, dsv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'canary.py' && window.CanaryFix && /test_canary\.py/.test(content)) { var cnv = validateBundleDelivery(content, 'test ladder level 26\b canary deployment bounded canary ab baseline comparison auto rollback exact rollback never 100% without approval'); return await __pyExecGate(content, asm, cnv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'flywheel.py' && window.FlywheelFix && /test_flywheel\.py/.test(content)) { var fwv = validateBundleDelivery(content, 'test ladder level 25\b privacy data flywheel consent gate no consent no ingest pii redaction recall lineage hash poison detection disjoint splits snapshot rollback'); return await __pyExecGate(content, asm, fwv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'policy.py' && window.PolicyFix && /test_policy\.py/.test(content)) { var pov = validateBundleDelivery(content, 'test ladder level 24\b policy safety engine allow deny escalate default deny no silent allow red-team precision recall over-refusal failures reported human escalation audit'); return await __pyExecGate(content, asm, pov, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'train_adapter.py' && window.LoraFix && /test_lora\.py/.test(content)) { var lov = validateBundleDelivery(content, 'test ladder level 23\b lora adapter frozen base immutable held-out improvement contamination clean merge unmerge exact rollback'); return await __pyExecGate(content, asm, lov, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'train_dist.py' && window.DistFix && /test_dist\.py/.test(content)) { var dv = validateBundleDelivery(content, 'test ladder level 22\b distributed training simulated workers sharded checkpoints exact resume equivalence no deadlock'); return await __pyExecGate(content, asm, dv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'serve.py' && window.TenantFix && /test_serve\.py/.test(content)) { var tv = validateBundleDelivery(content, 'test ladder level 21\b multi-tenant serving hashed api keys tenant isolation quotas rate limits observability p95 audit hash'); return await __pyExecGate(content, asm, tv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'serve.py' && window.InferenceFix) { var iv = validateBundleDelivery(content, 'test ladder level 13\b inference serving streaming replies kv cache batching quantization tokens-per-second'); return await __pyExecGate(content, asm, iv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'evaluate.py' && window.EvalFix) { var ev = validateBundleDelivery(content, 'test ladder level 12\b evaluation harness held-out perplexity contamination checkpoint comparison'); return await __pyExecGate(content, asm, ev, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'train.py' && window.ScalingFix && /scaling\.md/.test(content) && /test_train\.py/.test(content)) { var sv = validateBundleDelivery(content, 'test ladder level 11\b scaling-law mixed precision gradient accumulation checkpoint'); return await __pyExecGate(content, asm, sv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'train.py' && window.TransformerFix) { var tv = validateBundleDelivery(content, 'tiny transformer language model from scratch no pretrained weights checkpoint'); return await __pyExecGate(content, asm, tv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'prepare_data.py' && window.DatasetFix) { var dv = validateBundleDelivery(content, 'dataset bpe tokenizer train validation test no leakage'); return await __pyExecGate(content, asm, dv, 'Python bundle validation + intake gate'); }
            if (asm.entry === 'server.js' && (window.BackendCrudFix || window.AuthFix || window.RealtimeFix || window.OfflineFix)) { var __offCtx = /sync\.js|offline-queue|conflict copy/.test(String(content || '')); var __rtCtx = !__offCtx && /load-test\.js|EventSource|text\/event-stream/.test(String(content || '')); var __authCtx = !__offCtx && !__rtCtx && /auth\.js|scrypt/.test(String(content || '')); var bv = validateBundleDelivery(content, __offCtx ? 'mobile desktop offline sync merge two devices conflict preserves both' : (__rtCtx ? 'realtime scale basics live notes reconnect pagination cache rate limit load test' : (__authCtx ? 'auth security accounts own notes only' : 'backend crud notes service'))); return { ok: bv.ok, errors: bv.errors, assembly: asm.record, evidence: { basis: 'static Node bundle validation + intake ' + (__offCtx ? 'offline-sync' : (__rtCtx ? 'realtime/scale' : (__authCtx ? 'auth/security' : 'CRUD'))) + '/output gate (browser cannot execute Node; test.js run is bench/device evidence)' } }; }
            if (asm.files && asm.files.some(function (fl) { return /\.py$/i.test(fl.path); })) { var gv = validateBundleDelivery(content); return await __pyExecGate(content, asm, gv, 'Python bundle validation'); }
            var staticCheck = staticCheckAssembled(asm);
            if (!staticCheck.ok) return { ok: false, errors: staticCheck.errors, assembly: asm.record };
            var sandboxHtml;
            try { sandboxHtml = buildSandboxEntryHtml(asm); }
            catch (e) { return { ok: false, errors: ['Sandbox run could not be assembled: ' + (e && e.message ? e.message : e)], assembly: asm.record }; }
            var harnessExpected = /__idirectorHarness|ALL TESTS RAN CLEAN/.test(String(content || ''));
            var weatherExpected = /Austin 72F Sunny|fetchWeather/.test(String(content || ''));
            return new Promise(function (resolve) {
                var errors = [], finished = false, measurements = [], loadMeasurements = 0;
                var frame = document.createElement('iframe');
                frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;opacity:0;pointer-events:none;';
                frame.setAttribute('sandbox', 'allow-scripts');
                function onMsg(ev) {
                    if (!ev.data) return;
                    if (ev.data.idirectorRunError) errors.push(ev.data.idirectorRunError);
                    if (ev.data.idirectorRunEvidence) {
                        measurements.push(ev.data.idirectorRunEvidence);
                        if (ev.data.idirectorRunEvidence.loadFired) {
                            loadMeasurements++;
                            var harnessDone = measurements.some(function (m) { return m.harness && m.harness.done === true; });
                            if (loadMeasurements >= 2 && (!harnessExpected || harnessDone)) finish();
                        }
                    }
                }
                function finish() {
                    if (finished) return; finished = true;
                    window.removeEventListener('message', onMsg);
                    var merged = mergeRunEvidence(measurements, errors);
                    merged.harnessRequired = harnessExpected;
                    merged.requiredOutputLines = weatherExpected && window.WeatherFix
                        ? WeatherFix.requiredOutput.slice() : ['ALL TESTS RAN CLEAN'];
                    var verdict = evaluateRunEvidence(merged);
                    var record = { ranAt: new Date().toISOString(), reportedBack: merged.reportedBack, loadFired: merged.loadFired, runtimeErrors: merged.runtimeErrors, domChildren: merged.dom.bodyChildren, visibleTextChars: merged.dom.visibleTextChars, canvases: merged.canvases, init: merged.init, basis: verdict.basis, harness: merged.harness, outputText: merged.outputText };
                    try { frame.remove(); } catch (e) {}
                    resolve({ ok: verdict.ok, errors: verdict.errors, evidence: record, assembly: asm.record });
                }
                window.addEventListener('message', onMsg);
                setTimeout(finish, (asm.libraries && asm.libraries.length) ? 10000 : (harnessExpected ? 8000 : 4000));
                var probe = '<script>(function(){try{void window.localStorage}catch(e){var __mk=function(){var m={};return{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}};try{Object.defineProperty(window,"localStorage",{value:__mk()})}catch(_){}try{Object.defineProperty(window,"sessionStorage",{value:__mk()})}catch(_){}}'
                    + 'function sendErr(m){try{parent.postMessage({idirectorRunError:m},"*")}catch(e){}}'
                    + 'window.addEventListener("error",function(e){sendErr(String(e.message||"script error"))});'
                    + 'window.addEventListener("unhandledrejection",function(e){sendErr("unhandled rejection: "+String(e.reason))});'
                    + 'function sampleCanvas(c){var rec={w:c.width||0,h:c.height||0,tainted:false};'
                    + 'if(!c.width||!c.height){rec.tainted=true;return rec}'
                    + 'try{var sw=Math.max(1,Math.min(128,c.width)),sh=Math.max(1,Math.min(128,c.height));'
                    + 'var off=document.createElement("canvas");off.width=sw;off.height=sh;'
                    + 'var ctx=off.getContext("2d");ctx.drawImage(c,0,0,sw,sh);'
                    + 'var data=ctx.getImageData(0,0,sw,sh).data;'
                    + 'var total=sw*sh,drawn=0,colorSet={},lumSum=0,lumSq=0,regionSet={};'
                    + 'for(var i=0;i<total;i++){var r=data[i*4],g=data[i*4+1],b=data[i*4+2],a=data[i*4+3];'
                    + 'var L=0.2126*r+0.7152*g+0.0722*b;lumSum+=L;lumSq+=L*L;'
                    + 'colorSet[((r>>3)<<10)|((g>>3)<<5)|(b>>3)]=1;'
                    + 'if(!(r===0&&g===0&&b===0&&a===0)){drawn++;var gx=Math.min(2,Math.floor((i%sw)/(sw/3))),gy=Math.min(2,Math.floor(Math.floor(i/sw)/(sh/3)));regionSet[gx+"x"+gy]=1}}'
                    + 'rec.drawnPct=Math.round(drawn*1000/total)/10;'
                    + 'rec.colors=Object.keys(colorSet).length;'
                    + 'var mean=lumSum/total;rec.lumStd=Math.round(Math.sqrt(Math.max(0,lumSq/total-mean*mean))*10)/10;'
                    + 'rec.regions=Object.keys(regionSet).length;'
                    + '}catch(e){rec={w:c.width||0,h:c.height||0,tainted:true}}'
                    + 'return rec}'
                    + 'function measure(fired){var h=window.__idirectorHarness||null;var ot=document.getElementById("test-output");var ev={loadFired:!!fired,init:{flag:!!window.__idirectorInit,canvasCount:document.querySelectorAll("canvas").length},dom:{bodyChildren:document.body?document.body.children.length:0,visibleTextChars:document.body?String(document.body.innerText||"").trim().length:0},canvases:[],harness:h?{done:!!h.done,ok:!!h.ok,lines:Array.isArray(h.lines)?h.lines.slice(0,40):[]}:null,outputText:(ot?String(ot.textContent||""):String(document.body?document.body.innerText||"":"")).slice(0,4000)};'
                    + 'try{var cs=document.querySelectorAll("canvas");for(var i=0;i<cs.length&&i<4;i++)ev.canvases.push(sampleCanvas(cs[i]))}catch(e){}'
                    + 'try{parent.postMessage({idirectorRunEvidence:ev},"*")}catch(e){}}'
                    + 'measure(false);'
                    + 'function scheduleMeasure(ms){var done=false;function go(){if(done)return;done=true;measure(true)}setTimeout(function(){try{requestAnimationFrame(go)}catch(e){}setTimeout(go,250)},ms)}'
                    + 'window.addEventListener("load",function(){scheduleMeasure(500);scheduleMeasure(2000)});'
                    + 'var hp=0,hsent=false;var hiv=setInterval(function(){hp++;var h=window.__idirectorHarness;if(h&&h.done&&!hsent){hsent=true;clearInterval(hiv);measure(true)}else if(hp>=70)clearInterval(hiv)},100);'
                    + '})();</scr' + 'ipt>';
                var runContent = sandboxHtml;
                var html, probeAt = -1;
                var headOpen = /<head(?:\s[^>]*)?>/i.exec(runContent);
                var htmlOpen = /<html(?:\s[^>]*)?>/i.exec(runContent);
                var docType = /^\s*<!doctype[^>]*>/i.exec(runContent);
                if (headOpen) probeAt = headOpen.index + headOpen[0].length;
                else if (htmlOpen) probeAt = htmlOpen.index + htmlOpen[0].length;
                else if (docType) probeAt = docType[0].length;
                if (probeAt >= 0) html = runContent.slice(0, probeAt) + probe + runContent.slice(probeAt);
                else html = probe + runContent;
                frame.srcdoc = html;
                document.body.appendChild(frame);
            });
        }
        // runTool: the two tools a teammate can call from its reply.
        function runTool(tool) {
            if (!tool || !tool.tool) return null;
            if (tool.tool === 'save_memory' && tool.text) {
                var el = document.getElementById('shared-memory-textarea');
                try {
                    var current = localStorage.getItem(MEMORY_LS_KEY) || '';
                    var entry = '- ' + tool.text;
                    var opId = window.__currentTaskOpId || null;
                    var ops = [];
                    try { ops = JSON.parse(localStorage.getItem('idirector-memory-ops-v1') || '[]'); if (!Array.isArray(ops)) ops = []; } catch (e) { ops = []; }
                    if (opId && ops.some(function (o) { return o && o.opId === opId; })) {
                        if (el && !memoryBoxDirty) { el.value = current; memoryBoxBase = current; }
                        return 'saved to shared memory: ' + current + ' [already applied — duplicate execution of the same operation absorbed]';
                    }
                    var seedBase = (!current && el && !memoryBoxDirty) ? el.value : current;
                    var next = seedBase ? seedBase + '\n' + entry : entry;
                    localStorage.setItem(MEMORY_LS_KEY, next);
                    var readBack = localStorage.getItem(MEMORY_LS_KEY);
                    if (readBack !== next) return 'save failed: read-back mismatch';
                    if (opId) {
                        ops.push({ opId: opId, at: Date.now() });
                        if (ops.length > 300) ops = ops.slice(-300);
                        try { localStorage.setItem('idirector-memory-ops-v1', JSON.stringify(ops)); } catch (e) {}
                    }
                    if (el && !memoryBoxDirty) { el.value = readBack; memoryBoxBase = readBack; }
                    else if (el && memoryBoxDirty) { logActivity('Shared memory was updated by a teammate save while you have unsaved edits in the Memory box. Your edit is preserved; saving it will ask you to resolve the conflict.', 'info'); showMemoryConflict(readBack); }
                    return 'saved to shared memory: ' + readBack;
                } catch (e) { return 'save failed: ' + (e.message || ''); }
            }
            if (tool.tool === 'ask_teammate' && tool.teammate && tool.task) {
                var mate = appState.teammates.find(function (m) { return m.name === tool.teammate; });
                if (!mate) return 'no teammate named ' + tool.teammate;
                var t = window.iDirector ? window.iDirector.createDispatch(String(tool.task), '', mate.name) : null;
                if (t) logActivity('Teammate handoff: ' + mate.name + ' was asked to ' + tool.task, 'info');
                return t ? 'dispatched to ' + mate.name : 'dispatch failed';
            }
            return 'unknown tool';
        }
        // pullToolLine: find a TOOL: {...} line in a reply, run it, return the reply without it.
        function pullToolLine(text) {
            var tool = null, cleaned = text;
            var m = text.match(/^TOOL:\s*(\{[\s\S]*\})\s*$/m);
            if (m) {
                try { tool = JSON.parse(m[1]); } catch (e) { tool = null; }
                if (tool) cleaned = text.replace(m[0], '').trim();
            }
            return { tool: tool, cleaned: cleaned };
        }
        function workLogFor(mate) { if (!mate.workLog) mate.workLog = []; return mate.workLog; }
        window.checkDeliveryHtml = checkDeliveryHtml;
        window.verifyDelivery = verifyDelivery;
        window.runTool = runTool;
        window.pullToolLine = pullToolLine;

        // ---------- Self-tuning model (round 8) ----------
        // The app's own learning model, trained on its own dispatches:
        // a router (success rates per role and task type) plus a tiny
        // logistic regression in plain JS predicting whether a delivery
        // will run clean. Gemini still writes the work; the model
        // optimizes the operation.
        function modelData() {
            if (!appState.modelData) appState.modelData = { examples: [], weights: [0, 0, 0, 0, 0], bias: 0 };
            return appState.modelData;
        }
        function routerScore(role, type, seat, skill) {
            var d = modelData();
            var ok = 0, n = 0;
            d.examples.forEach(function (e) {
                if (!e || e.reward === null) return;
                var seatMatch = seat ? (e.seat ? e.seat === seat : e.role === role) : e.role === role;
                var skillMatch = skill ? e.skill === skill : true;
                if (seatMatch && skillMatch && e.type === type) { n++; if (e.ok) ok++; }
            });
            // Laplace-smoothed: starts at 0.5 with no data.
            return (ok + 1) / (n + 2);
        }
        function featuresFrom(task, mate) {
            var type = dispatchTypeFor(task.title || '');
            return [
                type === 'build' ? 1 : 0,
                type === 'research' ? 1 : 0,
                task.skill ? 1 : 0,
                routerScore(mate ? mate.role : '', type),
                Math.min(1, ((task.brief || '').length || 0) / 500)
            ];
        }
        function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }
        function modelPredict(task, mate) {
            var d = modelData();
            if (!d.examples.length) return 0.5;
            var x = featuresFrom(task, mate);
            var s = d.bias;
            for (var i = 0; i < 5; i++) s += d.weights[i] * x[i];
            return sigmoid(s);
        }
        function modelTrain() {
            var d = modelData();
            var lr = 0.1, epochs = 200;
            for (var ep = 0; ep < epochs; ep++) {
                var gw = [0, 0, 0, 0, 0], gb = 0;
                d.examples.forEach(function (e) {
                    var x = featuresFrom({ title: e.task, skill: e.skill, brief: e.brief || '' }, { role: e.role });
                    var s = d.bias;
                    for (var i = 0; i < 5; i++) s += d.weights[i] * x[i];
                    var p = sigmoid(s);
                    var err = p - (e.ok ? 1 : 0);
                    for (var i = 0; i < 5; i++) gw[i] += err * x[i];
                    gb += err;
                });
                var n = Math.max(1, d.examples.length);
                for (var i = 0; i < 5; i++) d.weights[i] -= lr * gw[i] / n;
                d.bias -= lr * gb / n;
            }
        }
        function modelRecord(task, mate, ok, attempts) {
            var d = modelData();
            var review = null;
            try { review = (appState.reviews || []).filter(function (r) { return r.taskId === task.id; }).pop() || null; } catch (e) {}
            var reward = null, reviewStatus = review ? review.status : '';
            if (review && review.status === 'approved' && review.verified === true) reward = 1;
            else if (review && (review.status === 'rejected' || review.verified === false)) reward = -1;
            else if (!review) reward = ok ? 1 : -1;
            if (reward !== null && attempts) reward -= Math.min(0.3, 0.1 * attempts);
            d.examples.push({ task: task.title, seat: mate ? mate.name : '', role: mate ? mate.role : '', type: dispatchTypeFor(task.title || ''), skill: task.skill || '', brief: String(task.brief || '').slice(0, 500), ok: reward === null ? !!ok : reward > 0, reward: reward, reviewStatus: reviewStatus, verified: review ? review.verified === true : !!ok, retries: attempts || 0, time: new Date().toISOString() });
            if (d.examples.length > 200) d.examples = d.examples.slice(-200);
            modelTrain();
        }
        function modelAccuracy() {
            var d = modelData();
            if (!d.examples.length) return null;
            var right = 0;
            d.examples.forEach(function (e) {
                var p = modelPredict({ title: e.task, skill: e.skill, brief: e.brief || '' }, { role: e.role });
                if ((p >= 0.5) === !!e.ok) right++;
            });
            return right / d.examples.length;
        }
        function modelRoute(order) {
            var type = dispatchTypeFor(order || '');
            return (appState.teammates || []).filter(function (m) { return m.name !== 'Operator' && m.name !== 'Assistant'; })
                .map(function (m) {
                    var routed = (typeof routeMasterSkillDetail === 'function') ? routeMasterSkillDetail(m, order || '', '') : { skill: '', relevance: 0, rewardBonus: 0 };
                    var skill = routed.skill;
                    var rew = (typeof seatSkillReward === 'function' && skill) ? seatSkillReward(m, skill) : { n: 0, bonus: 0 };
                    // Relevance magnitude leads; clean-rate/reward only break near-ties.
                    var score = routed.relevance + routerScore(m.role, type, m.name, skill || null) * 0.1 + routed.rewardBonus;
                    return { seat: m.name, role: m.role, skill: skill, relevance: Math.round(routed.relevance * 1000) / 1000, n: rew.n, score: Math.round(score * 1000) / 1000 };
                }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
        }
        function modelGuidance(order) {
            var d = modelData();
            if (!d.examples.length) return '';
            var type = dispatchTypeFor(order || '');
            var best = null, bestScore = -1, bestRate = 0, bestRelevance = 0, bestSkill = '';
            appState.teammates.forEach(function (m) {
                if (m.name === 'Operator' || m.name === 'Assistant') return;
                var routed = (typeof routeMasterSkillDetail === 'function') ? routeMasterSkillDetail(m, order || '', '') : { skill: '', relevance: 0, rewardBonus: 0 };
                var rate = routerScore(m.role, type, m.name, routed.skill || null);
                var s = routed.relevance + rate * 0.1 + routed.rewardBonus;
                if (s > bestScore) { bestScore = s; bestRate = rate; bestRelevance = routed.relevance; bestSkill = routed.skill; best = m; }
            });
            if (!best || bestRelevance <= 0) return '';
            var n = d.examples.filter(function (e) { return e.reward !== null && e.type === type && e.skill === bestSkill && (e.seat ? e.seat === best.name : e.role === best.role); }).length;
            if (!n) return 'Model guidance: ' + best.name + ' (' + best.role + ') is the best skill match (' + bestSkill + '); no clean-rate evidence yet for that seat and skill.';
            return 'Model guidance: for ' + type + ' work, ' + best.name + ' (' + best.role + ') runs clean ' + Math.round(bestRate * 100) + '% of the time (' + n + ' matching examples so far). Skill relevance wins first; clean rate only breaks near-ties.';
        }
        function modelLesson() {
            var d = modelData();
            if (!d.examples.length) return 'No dispatches yet - the model learns from every finished dispatch.';
            var byRole = {};
            d.examples.forEach(function (e) {
                if (!byRole[e.role]) byRole[e.role] = { ok: 0, n: 0 };
                byRole[e.role].n++; if (e.ok) byRole[e.role].ok++;
            });
            var best = null, bestRate = -1;
            Object.keys(byRole).forEach(function (r) {
                var rate = byRole[r].ok / byRole[r].n;
                if (rate > bestRate) { bestRate = rate; best = r; }
            });
            return 'Across ' + d.examples.length + ' dispatches, ' + (best || 'the team') + ' runs clean most often (' + Math.round(bestRate * 100) + '%). The Operator now leans on that when it plans.';
        }
        function renderModelTab() {
            var el = document.getElementById('model-panel');
            if (!el) return;
            var d = modelData();
            var acc = modelAccuracy();
            var pred = modelPredict({ title: 'Build a widget', skill: 'Build single-file HTML app', brief: '' }, { name: 'Finn', role: 'Software Engineer' });
            var rows = '';
            ['Software Engineer', 'Product Manager', 'Security Lead', 'QA Engineer', 'Researcher', 'Designer', 'Content Writer', 'Data Analyst'].forEach(function (role) {
                ['build', 'research', 'general'].forEach(function (type) {
                    var n = d.examples.filter(function (e) { return e.role === role && e.type === type; }).length;
                    if (!n) return;
                    rows += '<div class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 mb-1"><span class="text-xs text-white">' + esc(role) + ' - ' + type + '</span><span class="text-xs text-indigo-300 font-mono">' + Math.round(routerScore(role, type) * 100) + '% clean (' + n + ')</span></div>';
                });
            });
            el.innerHTML = '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl mb-4"><h3 class="text-xs font-bold text-white mb-2">Training examples</h3><p class="text-xs text-slate-300">' + d.examples.length + ' dispatches recorded' + (acc === null ? '' : ' - Fit on past work (training): ' + Math.round(acc * 100) + '%') + '</p><p class="text-xs text-slate-300 mt-2">Prediction for the next build: ' + Math.round(pred * 100) + '% chance it runs clean.</p></div>'
                + '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl mb-4"><h3 class="text-xs font-bold text-white mb-2">Who runs clean</h3>' + (rows || '<p class="text-xs text-slate-500">No examples yet - run a dispatch and the scores appear here.</p>') + '</div>'
                + '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl"><h3 class="text-xs font-bold text-white mb-2">What it learned</h3><p class="text-xs text-slate-300">' + esc(modelLesson()) + '</p><button onclick="modelTrain(); renderModelTab();" class="mt-3 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Retrain now</button></div>';
        }
        window.iDirectorModel = {
            predict: modelPredict,
            routerScore: routerScore,
            record: modelRecord,
            train: modelTrain,
            accuracy: modelAccuracy,
            guidance: modelGuidance,
            route: modelRoute,
            lesson: modelLesson,
            data: modelData
        };
        // Navigation Controller
        function switchTab(tabId) {
            var __dev=false; try { if(new URLSearchParams(location.search).get('dev')==='1')localStorage.setItem('idirector-dev-tools-v1','1'); __dev=localStorage.getItem('idirector-dev-tools-v1')==='1'; } catch(e) {}
            if(!__dev && ['operator','memory','agentfs','model','ladder','nano-op-panel'].indexOf(tabId)>-1) tabId='settings';
            try { localStorage.setItem('idirector-tab-v1', tabId); } catch (e) {}
            document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('header nav button').forEach(el => {
                el.classList.remove('bg-indigo-600', 'text-white', 'shadow-sm');
                el.classList.add('text-slate-400');
            });
            var __tabEl = document.getElementById(`tab-${tabId}`);
            if (!__tabEl) { /* never blank the app on a bad tab id */
                __tabEl = document.getElementById('tab-settings') || document.getElementById('tab-surface');
                try { logActivity('switchTab: unknown tab "' + tabId + '" — showing Settings instead of a blank screen.', 'error'); } catch (e) {}
            }
            if (__tabEl) __tabEl.classList.remove('hidden');
            if (__tabEl && (tabId === 'settings' || (window.__settingsGroup && window.__settingsGroup[tabId]))) __tabEl.scrollTop = 0;
            const btn = document.getElementById(`nav-${tabId}`) || (window.__settingsGroup && window.__settingsGroup[tabId] ? document.getElementById('nav-settings') : null);
            if (btn) {
                btn.classList.add('bg-indigo-600', 'text-white', 'shadow-sm');
                btn.classList.remove('text-slate-400');
            }
            if(tabId === 'dispatch') renderDispatchBoard();
            if(tabId === 'chat') { renderChatSidebar(); renderChatMessages(); }
            if(tabId === 'team') renderTeamRoster();
            if(tabId === 'reviews') renderReviews();
            if(tabId === 'recurring') renderRecurring();
            if(tabId === 'channels') renderChannels();
            if(tabId === 'activity') renderActivityLog();
            if(tabId === 'operator') renderOperatorTab();
            if(tabId === 'model') renderModelTab();
            if(tabId === 'brain') { renderTeammateBrains(); try { if (typeof loadBrainConfig === 'function') loadBrainConfig(); } catch (e) {} }
            if(tabId === 'surface') renderSurfaceView();
            if(tabId === 'agentfs' && window.AgentFS) AgentFS.render();
            if(tabId === 'settings') { syncTeamNotesBox(); refreshDeviceSaveTruth(); }
            if(tabId === 'project' && typeof renderProjectFeed === 'function') renderProjectFeed();
            if(tabId === 'decisions' && typeof renderDecisions === 'function') renderDecisions();
            if(tabId === 'office' && typeof renderOfficeMap === 'function') renderOfficeMap();
            if(tabId === 'surface' && typeof updateHomeStrip === 'function') updateHomeStrip();
        }

        window.switchTab = switchTab;
        window.__switchTabStub = false;
        // Brain Settings Actions: keys vault-first via BrainVault.set;
        // localStorage holds metadata only ({key:'', keyInVault:name}).
        function rawStoredKey(lsKey) {
            try { var raw = JSON.parse(localStorage.getItem(lsKey) || 'null');
                return (raw && raw.key) ? String(raw.key) : ''; } catch (e) { return ''; }
        }
        function unmigratedPlaintextKey(lsKey, vaultName, seat) {
            // A pre-migration plaintext key that the vault does not yet
            // hold verbatim is the only durable copy. It is preserved
            // in place — never rewritten, never scrubbed — until
            // BrainVault migration verifies ciphertext for it.
            var raw = rawStoredKey(lsKey);
            if (!raw) return '';
            var vaulted = window.BrainVault ? BrainVault.key(vaultName, seat) : '';
            var durable = window.BrainVault && BrainVault.durable
                ? BrainVault.durable(vaultName, seat) : !!vaulted;
            return (raw === vaulted && durable) ? '' : raw;
        }
        function writeBrainMeta(lsKey, meta) {
            // Masked metadata only ({key:'', keyInVault:name} or a clear
            // tombstone). If an unmigrated plaintext key still rests in
            // this record, writing now would either re-write plaintext
            // or delete the only copy, so the write is deferred until
            // migration verifies; on migration failure nothing is
            // written and the legacy record stays untouched.
            if (meta.key) return false;
            var vaultName = meta.keyInVault || '';
            if (vaultName && unmigratedPlaintextKey(lsKey, vaultName, 'Operator')) {
                if (window.BrainVault && BrainVault.migrate) {
                    BrainVault.migrate().then(function () {
                        if (!unmigratedPlaintextKey(lsKey, vaultName, 'Operator')) {
                            try { localStorage.setItem(lsKey, JSON.stringify(meta)); } catch (e) {}
                            try { if (typeof loadBrainConfig === 'function') loadBrainConfig(); } catch (e) {}
                        }
                    }).catch(function () {});
                }
                return false;
            }
            try { localStorage.setItem(lsKey, JSON.stringify(meta)); return true; }
            catch (e) { return false; }
        }
        async function vaultSaveKey(vaultName, seat, typed, lsKey) {
            var key = String(typed || '').trim();
            if (!key) key = rawStoredKey(lsKey);
            if (!key) return { stored: 'none', durable: false, key: '' };
            if (window.BrainVault && BrainVault.key(vaultName, seat) === key) {
                var durable = BrainVault.durable ? BrainVault.durable(vaultName, seat) : true;
                return { stored: durable ? 'vault' : 'session', durable: durable, key: key };
            }
            if (!window.BrainVault || !BrainVault.set) throw new Error('vault-unavailable');
            var result = await BrainVault.set(vaultName, seat, key);
            result.key = key;
            return result;
        }
        function vaultStatusSuffix(result) {
            return result && result.stored === 'session'
                ? ' Saved for this session only — paste it again after a refresh.'
                : '';
        }
        function getBrainConfig() {
            var cfg = null;
            try {
                const stored = localStorage.getItem(BRAIN_LS_KEY);
                if (stored) cfg = JSON.parse(stored);
            } catch (e) {}
            if (!cfg) cfg = { key: '', model: appState.defaultModel || DEFAULT_MODEL, provider: 'nvidia', providerExplicit: false };
            if (cfg.provider && ['gemini', 'metamuse', 'nvidia'].indexOf(cfg.provider) === -1) {
                // Removed provider saved by an older build: normalize
                // onto the shared chain, drop its saved key, never
                // reinterpret that key for another provider.
                cfg.provider = 'nvidia'; cfg.providerExplicit = false;
                try { localStorage.removeItem('idirector-deepseek-v1'); } catch (e) {}
                try { var __meta = Object.assign({}, cfg); __meta.key = ''; __meta.keyInVault = 'GEMINI_API_KEY'; writeBrainMeta(BRAIN_LS_KEY, __meta); } catch (e) {}
            }
            // A non-Gemini model name in the Gemini slot (old
            // Default Model options) kills the fallback: the
            // Gemini endpoint rejects it. Normalize, never call it.
            if (!/^gemini-[\w.-]+$/i.test(cfg.model || '')) cfg.model = DEFAULT_MODEL;
            if (!cfg.key && window.BrainVault) cfg.key = BrainVault.key('GEMINI_API_KEY');
            if (window.__IDIRECTOR_SERVER_BRAIN__) { cfg.byokSaved = !!cfg.key; cfg.key = 'SERVER-GEMINI'; cfg.serverGemini = true; }
            return cfg;
        }

        function preferredBrainProvider(cfg) {
            cfg = cfg || getBrainConfig();
            return (cfg.providerExplicit && ['gemini', 'metamuse', 'nvidia'].indexOf(cfg.provider) !== -1) ? cfg.provider : 'nvidia';
        }
        // Removed-router provider deleted Dec 17 game round 3 (Billy
        // Dec 16: removed altogether). Saved configs naming it
        // normalize onto the shared NVIDIA/Gemini chain below.

        // ---------- Meta Muse provider (round 23) ----------
        // Meta's Model API (dev.meta.ai): the key is free to create, but
        // Meta bills API calls per token and advertises no free call
        // allowance — calls are not free. The key lives in the browser
        // only, under idirector-metamuse-v1, never in the app files.
        // Meta speaks the OpenAI chat API: POST
        // https://api.meta.ai/v1/chat/completions, model muse-spark-1.3.
        const METAMUSE_LS_KEY = 'idirector-metamuse-v1';
        const METAMUSE_API_URL = 'https://api.meta.ai/v1/chat/completions';
        const METAMUSE_DEFAULT_MODEL = 'muse-spark-1.3';
        function getMetaMuseConfig() {
            var cfg = null;
            try {
                const stored = localStorage.getItem(METAMUSE_LS_KEY);
                if (stored) cfg = JSON.parse(stored);
            } catch (e) {}
            if (!cfg) cfg = { key: '', model: METAMUSE_DEFAULT_MODEL };
            if (!cfg.key && window.BrainVault) cfg.key = BrainVault.key('METAMUSE_API_KEY');
            return cfg;
        }
        // ---------- NVIDIA provider (round 25) ----------
        // NVIDIA Build (build.nvidia.com): the key is free to create for
        // API testing. The key lives in the browser only, under
        // idirector-nvidia-v1, never in the app files. NVIDIA speaks the
        // OpenAI chat API. NVIDIA's API sends no CORS headers, so a
        // browser cannot call it directly: NVIDIA calls go through the
        // iDIRECTOR relay (worker/nvidia-relay.js), which forwards the
        // caller's key and request to NVIDIA and returns the answer.
        // This transit is disclosed to the buyer in the Brain tab
        // (#nvidia-relay-disclosure in index.html). Do not remove the
        // relay without a Director decision.
        const NVIDIA_LS_KEY = 'idirector-nvidia-v1';
        const NVIDIA_API_URL = 'https://idirector-nvidia-relay.billywcfouts.workers.dev/chat/completions';
        const NVIDIA_DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b'; /* Nemotron primary (Dec 19) */
        const NVIDIA_MODELS = ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'nvidia/nemotron-3.5-bolt-e4b', 'z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'qwen/qwen4-35b-a3b', 'poolside/laguna-xs-2.1'];
        // Servability-proven dead (Dec 16): mistral-large 410 EOL,
        // gemma-3 404. A saved config naming one is normalized to
        // the seat/shared model, never called and never displayed.
        const DEAD_NVIDIA_MODELS = ['mistralai/mistral-large-4-1t-a52b', 'google/gemma-3-12b-it', 'moonshotai/kimi-k3.1-pro']; /* Kimi out Dec 19: broken/unproven, never routed; saved config normalizes to Nemotron primary */
        // Per-seat NVIDIA secondary (Dec 16 brain table): seat Test
        // and dispatch fall primary -> secondary -> Gemini overall.
        const SEAT_SECONDARY_MODEL = {}; Object.keys(SEAT_MODEL_ASSIGNMENT).forEach(function (n) { SEAT_SECONDARY_MODEL[n] = SEAT_MODEL_ASSIGNMENT[n].secondary; });
        function getNvidiaConfig() {
            var cfg = null;
            try {
                const stored = localStorage.getItem(NVIDIA_LS_KEY);
                if (stored) cfg = JSON.parse(stored);
            } catch (e) {}
            if (!cfg) cfg = { key: '', model: NVIDIA_DEFAULT_MODEL };
            if (DEAD_NVIDIA_MODELS.indexOf(cfg.model) !== -1) cfg.model = NVIDIA_DEFAULT_MODEL;
            if (!cfg.key && window.BrainVault) cfg.key = BrainVault.key('NVIDIA_API_KEY');
            if (window.__IDIRECTOR_SERVER_BRAIN__) { cfg.byokSaved = !!cfg.key; cfg.key = 'SERVER-BRAIN'; cfg.serverBrain = true; } /* Dec 19: shared server brain wins in test mode; invalid saved BYOK cannot poison dispatch */
            return cfg;
        }
        function providerForModel(m) {
            m = m || '';
            if (m === 'muse-spark-1.3') return 'metamuse';
            if (NVIDIA_MODELS.indexOf(m) !== -1) return 'nvidia';
            return 'gemini';
        }
        function defaultModelForProvider(prov) {
            return prov === 'metamuse' ? METAMUSE_DEFAULT_MODEL : (prov === 'nvidia' ? NVIDIA_DEFAULT_MODEL : DEFAULT_MODEL);
        }
        function activeBrainKey() {
            var cfg = getBrainConfig();
            if (preferredBrainProvider(cfg) === 'metamuse') {
                var mm = getMetaMuseConfig();
                return { provider: 'metamuse', key: mm.key, model: mm.model || METAMUSE_DEFAULT_MODEL };
            }
            if (preferredBrainProvider(cfg) === 'nvidia') {
                var nv = getNvidiaConfig();
                return { provider: 'nvidia', key: nv.key, model: nv.model || NVIDIA_DEFAULT_MODEL };
            }
            return { provider: 'gemini', key: cfg.key, model: cfg.model || DEFAULT_MODEL };
        }

        // ---------- Free brains the Operator knows (round 15) ----------
        // The Operator cannot sign up for anything — a key still needs a
        // person to do the 2-minute signup and paste it once. What it CAN
        // do is pick the best free brain it already knows for the work,
        // and name the exact steps to get a key when one is missing.
        const FREE_BRAINS = [
            { provider: 'nvidia', model: 'nvidia/nemotron-3.5-lightning-30b-a3b', label: 'NVIDIA free (build.nvidia.com)', bestFor: 'big open models and extra capacity', cost: 'free', how: 'build.nvidia.com → sign in → API keys → generate a key → paste → Test' },
            { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini free (AI Studio)', bestFor: 'chat, reasoning, research', cost: 'free', how: 'AI Studio (aistudio.google.com) → Create API key → paste → Test' },
        ];
        function bestFreeBrainFor(type) {
            return FREE_BRAINS.find(function (b) { return b.provider === 'nvidia'; }) || FREE_BRAINS[0];
        }
        function freeBrainsText() {
            return FREE_BRAINS.map(function (b) { return '- ' + b.label + ', ' + b.cost + ', best for ' + b.bestFor + '. Get a key: ' + b.how; }).join('\n');
        }
        function brainForPrompt(name) {
            var b = resolveBrainFor(name);
            if (!b.key) return 'none';
            var label = b.provider === 'metamuse' ? 'Meta Muse' : (b.provider === 'nvidia' ? 'NVIDIA free' : 'Gemini free');
            return label + ' (' + (b.source === 'own' ? 'own key' : 'shared key') + ')';
        }

        // ---------- Free-key hunt (round 16) ----------
        // Maya, Finn, and Devon follow this team procedure (
        // approved by the Director). The Operator cannot sign up, cannot
        // create a key, and cannot paste — it walks the Director through
        // the steps, opens the right console page, and checks each step
        // lands. The Director does the signup and the paste.
        const FREE_BRAIN_HUNT = [
            'FREE-KEY HUNT — the team procedure Maya, Finn, and Devon follow for finding a new free model and issuing its key (approved by the Director).',
            'HONEST LIMIT: the Operator cannot sign up, cannot create a key, and cannot paste. It walks the Director through the steps, opens the right console page, and checks each step lands (key saved, Test passes, one dispatch runs). The Director does the signup and the paste. The Operator must never claim it signed up or created a key itself. A Scout free-model list comes from what the brain knows, so the Director confirms it is free on the console page before creating the key.',
            'PHASE 1 — FIND A NEW FREE MODEL: check developer platforms with a free tier (NVIDIA Build, Google AI Studio for Gemini) and launch announcements and community hubs (Hugging Face, Reddit r/LocalLLaMA and r/MachineLearning, tech Twitter/X) where new free API endpoints are shared. A model counts as free only if input AND output are both free. Prefer a reliable free tier over a short trial that wants a card with no warning.',
            'PHASE 2 — ISSUE A KEY, AI STUDIO (GEMINI FREE): open aistudio.google.com, log in, find Get API key, click Create API key, accept the terms if asked, Copy the key at once and keep it safe.',
            'PHASE 3 — INSTALL IT IN THE BRAIN TAB: open the app, go to the Brain tab, paste the key into the matching provider field, pick the free model from the dropdown if there is one, hit Save.',
            'PHASE 4 — VERIFY IT WORKS: run Test in the Brain tab (one tiny call that says whether it works), then send one simple test message or run one dispatch on it. If it errors (invalid key or rate limit), check the key was copied whole, with no extra spaces at the start or end.'
        ];
        function freeBrainHuntText() {
            return FREE_BRAIN_HUNT.join('\n');
        }

        // ---------- Teammate keys (round 10) ----------
        // Each teammate can carry their own free Gemini key, made the same
        // way the shared key was: AI Studio -> Create API key -> paste ->
        // Test. Stored under idirector-teammate-brains-v1, never in the
        // app files. Dispatches, chat replies and new faces use the
        // assignee's own key and fall back to the shared key; a teammate
        // with no key at all is blocked by name, with the fix named.
        const TEAMMATE_BRAINS_LS_KEY = 'idirector-teammate-brains-v1';
        function getTeammateBrains() {
            try { var raw = localStorage.getItem(TEAMMATE_BRAINS_LS_KEY); if (raw) return JSON.parse(raw) || {}; } catch (e) {}
            return {};
        }
        async function vaultOtherTeammateKeys(all, exceptName) {
            // Writing the whole teammate record must never re-write
            // another seat's plaintext key: vault every other seat
            // first (durable, verified by BrainVault.set), scrub in
            // memory, and throw before any localStorage write if that
            // cannot be done. The caller's typed input stays in its box.
            for (var seat in all) {
                if (seat === exceptName || !all[seat] || !all[seat].key) continue;
                if (all[seat].provider === 'deepseek' || String(all[seat].model || '').indexOf('deepseek/') === 0) {
                    all[seat] = { key: '', model: '', provider: '' };
                    continue;
                }
                if (!window.BrainVault || !BrainVault.set) throw new Error('vault-unavailable');
                var r = await BrainVault.set('BRAIN_API_KEY', seat, all[seat].key);
                if (!r || !r.durable) throw new Error('vault-not-durable');
                all[seat].key = ''; all[seat].keyInVault = 'BRAIN_API_KEY';
            }
        }
        function getTeammateBrain(name) {
            var all = getTeammateBrains();
            var own = all[name] || { key: '', model: '' };
            // Removed-provider own entry: clean it out, never render,
            // count, or re-save its key under another provider.
            if (own.provider === 'deepseek' || String(own.model || '').indexOf('deepseek/') === 0) {
                all[name] = { key: '', model: '', provider: '' };
                try { if (window.BrainVault && BrainVault.clear) BrainVault.clear('BRAIN_API_KEY', name).catch(function () {}); } catch (e) {}
                var otherPlaintext = Object.keys(all).some(function (s) { return all[s] && all[s].key; });
                if (!otherPlaintext) {
                    try { localStorage.setItem(TEAMMATE_BRAINS_LS_KEY, JSON.stringify(all)); } catch (e) {}
                } else if (window.BrainVault && BrainVault.migrate) {
                    // Rewriting now would re-write another seat's
                    // plaintext; migration scrubs the record once every
                    // seat is vaulted. Legacy record stays untouched.
                    BrainVault.migrate().catch(function () {});
                }
                return { key: '', model: '' };
            }
            if (DEAD_NVIDIA_MODELS.indexOf(own.model) !== -1) { own = { key: own.key || '', model: '', provider: 'nvidia' }; }
            if (!own.key && window.BrainVault) own.key = BrainVault.key('BRAIN_API_KEY', name);
            return own;
        }
        async function saveTeammateBrain(name, key, model) {
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            var all = getTeammateBrains();
            var m = (model && String(model).indexOf('deepseek/') !== 0 && DEAD_NVIDIA_MODELS.indexOf(model) === -1) ? model : DEFAULT_MODEL;
            if (model && String(model).indexOf('deepseek/') === 0) key = '';
            var typed = String(key || '').trim();
            var existingRaw = (all[name] && all[name].key) || '';
            var result = { stored: 'none', durable: false };
            await vaultOtherTeammateKeys(all, name);
            if (typed || existingRaw) {
                result = await vaultSaveKey('BRAIN_API_KEY', name, typed || existingRaw, TEAMMATE_BRAINS_LS_KEY);
            }
            all[name] = { key: '', keyInVault: 'BRAIN_API_KEY', model: m, provider: providerForModel(m) };
            try { localStorage.setItem(TEAMMATE_BRAINS_LS_KEY, JSON.stringify(all)); } catch (e) {}
            return result;
        }
        async function clearTeammateBrain(name) {
            var all = getTeammateBrains();
            try {
                await vaultOtherTeammateKeys(all, name);
                if (window.BrainVault && BrainVault.clear) await BrainVault.clear('BRAIN_API_KEY', name);
                else if (all[name] && all[name].keyInVault) throw new Error('vault-unavailable');
            } catch (e) {
                // Fail-closed: nothing cleared, no record rewritten, the
                // typed key stays in its box (no re-render).
                logActivity(name + "'s key was not removed \u2014 the secure vault is unavailable, so nothing was cleared. Your typed key stays in the box.", 'error');
                return;
            }
            if (all[name]) { all[name].key = ''; delete all[name].keyInVault; }
            try { localStorage.setItem(TEAMMATE_BRAINS_LS_KEY, JSON.stringify(all)); } catch (e) {}
            renderTeammateBrains();
        }
        function teammateKeyStatus(name) {
            if (getTeammateBrain(name).key) return 'own';
            if (activeBrainKey().key || getNvidiaConfig().key || getBrainConfig().key || getMetaMuseConfig().key) return 'shared';
            return 'none';
        }
        function resolveBrainFor(name) {
            var own = getTeammateBrain(name);
            /* Crew routing (Billy Fouts, Dec 11 2026): NVIDIA keys are
               the team brains. A saved shared NVIDIA key routes every
               seat NVIDIA-first (seat primary wins; own model is the last leg); stale
               stale own assignments never pre-empt it. */
            var __sharedNv = getNvidiaConfig();
            if (__sharedNv.key) {
                var __ownProv = own.provider || providerForModel(own.model || '');
                var __seat = (appState.teammates || []).find(function (m) { return m.name === name; });
                var __seatModel = (__seat && NVIDIA_MODELS.indexOf(__seat.model) >= 0) ? __seat.model : null;
                var __ownModel = (__ownProv === 'nvidia' && NVIDIA_MODELS.indexOf(own.model) >= 0) ? own.model : null;
                var __pinModel = (name === 'Operator' || name === 'Assistant') ? 'nvidia/nemotron-3.5-super-vl-120b-a12b' : null;
                return { key: __sharedNv.key, model: __pinModel || __seatModel || __ownModel || __sharedNv.model || NVIDIA_DEFAULT_MODEL, source: 'shared-nvidia', provider: 'nvidia', seat: name };
            }
            /* Brain law: NVIDIA primary -> NVIDIA secondary -> Gemini
               overall fallback -> optional own key last. The shared
               Gemini slot therefore resolves before a seat's own key;
               brainGenerate appends the own key as the final leg.
               Shared Meta is never a chain leg: it resolves only when
               nothing in the chain is saved (user-selected own brain). */
            var __g = getBrainConfig();
            if (__g.key) return { key: __g.key, model: __g.model || DEFAULT_MODEL, source: 'shared', provider: 'gemini', seat: name };
            if (own.key && own.provider !== 'deepseek' && String(own.model || '').indexOf('deepseek/') !== 0) {
                var prov = own.provider || providerForModel(own.model || '');
                return { key: own.key, model: own.model || defaultModelForProvider(prov), source: 'own', provider: prov, seat: name };
            }
            var __mm = getMetaMuseConfig();
            if (__mm.key) return { key: __mm.key, model: __mm.model || METAMUSE_DEFAULT_MODEL, source: 'shared', provider: 'metamuse', seat: name };
            var active = activeBrainKey();
            return { key: '', model: active.model, source: 'none', provider: active.provider };
        }
        async function testTeammateBrain(name) {
            // One tiny call pinned to ONE slot (maxProviders: 1) so a
            // fallback answer can never mask a rejected key: the
            // teammate's OWN key if saved; otherwise the shared
            // Gemini fallback slot (the seat's named fallback brain);
            // otherwise whatever shared brain dispatch would resolve.
            // Dec 17 fix: a shared-key seat used to return false here
            // without any call, so the row read 'Rejected — check the
            // key' even with Gemini saved in the shared slot.
            var own = getTeammateBrain(name);
            var targets = [];
            var __push = function (t) {
                if (t && t.key && !targets.some(function (x) { return x.provider === t.provider && x.model === t.model && x.key === t.key; })) targets.push(t);
            };
            // Dispatch brain first (what a real dispatch would use),
            // then the shared Gemini fallback slot, then the seat's
            // own key if distinct. Each call pinned to one slot and
            // the answer named, so no slot masks another. A dead own
            // key must not read Rejected while dispatch works.
            var __r = resolveBrainFor(name);
            if (__r && __r.key) __push({ key: __r.key, model: __r.model, provider: __r.provider });
            // Seat secondary on the same NVIDIA key: a dead/slow
            // primary model (Devon laguna live) must not read
            // Rejected when the seat's named secondary answers.
            var __seatRow = (appState.teammates || []).find(function (m) { return m.name === name; });
            if (__seatRow && getNvidiaConfig().key && NVIDIA_MODELS.indexOf(__seatRow.model) >= 0) __push({ key: getNvidiaConfig().key, model: __seatRow.model, provider: 'nvidia' });
            var __sec = SEAT_SECONDARY_MODEL[name];
            var __nvShared = getNvidiaConfig();
            if (__sec && __nvShared.key) __push({ key: __nvShared.key, model: __sec, provider: 'nvidia' });
            var __g = getBrainConfig();
            if (__g.key) __push({ key: __g.key, model: __g.model || DEFAULT_MODEL, provider: 'gemini' });
            if (own.key && own.provider !== 'deepseek' && String(own.model || '').indexOf('deepseek/') !== 0) {
                var prov = own.provider || providerForModel(own.model || '');
                __push({ key: own.key, model: own.model || defaultModelForProvider(prov), provider: prov });
            }
            if (!targets.length) return 'nokey';
            var __lastErr=null, __lastProvider=null;
            for (var __i = 0; __i < targets.length; __i++) {
                var target = targets[__i];
                try {
                    await brainGenerate('Reply with the single word ok.', { key: target.key, model: target.model, provider: target.provider, exactProvider: true, maxProviders: 1, seat: name, timeoutMs: 45000, receiptFallback: __i > 0, brainStatusHint: __i === 0 ? 'active' : 'fallback' });
                    return { provider: target.provider, model: target.model, fallback: __i > 0 };
                } catch (e) { __lastErr=e; __lastProvider=target.provider; }
            }
            var __cls = classifyBrainError(__lastProvider, __lastErr); return { failed:true, kind:__cls.kind, message:__cls.message };
        }
        function teammateModelOptions(selected) {
            var opts = NVIDIA_MODELS.map(function (m, i) { return [m, 'NVIDIA brain — option ' + (i + 1) + ' (free)']; })
                .concat([['gemini-3.5-flash-lite', 'Gemini backup (free)']]);
            return opts.map(function (o) {
                return '<option value="' + esc(o[0]) + '"' + (selected === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
            }).join('');
        }
        function ownLegStateText(own, primary) {
            if (own && own.key) return 'Own key active: it runs only after the primary brain, backup brain, and Gemini backup.';
            if (own && own.model) return 'A saved own-key choice is inactive — no own key saved; this seat runs its primary brain above.';
            return 'No own key/model saved — picker shows the primary as a starting point only and changes nothing until you Save a key.';
        }
        function assistantBrainRow() {
            // Display-only management row: Assistant is never added to
            // appState.teammates (dispatch roster stays Operator + 15).
            var m = { name: 'Assistant', role: "Director's Assistant", model: 'nvidia/nemotron-3.5-super-vl-120b-a12b' };
            var own = getTeammateBrain('Assistant');
            var status = teammateKeyStatus('Assistant');
            var statusText = status === 'own' ? 'Own key saved' : (status === 'shared' ? 'Using the shared key' : 'No key — blocked until a key is saved');
            var statusCls = status === 'none' ? 'text-red-400' : 'text-emerald-400';
            return '<div class="bg-slate-900 border border-indigo-800 rounded-lg p-3 mb-2">'
                + '<div class="flex items-center justify-between"><span class="text-xs font-bold text-white">Assistant <span class="text-slate-400 font-normal">(Director\'s Assistant)</span> <span class="text-[10px] text-indigo-300">Management — not a dispatch seat; routes through Operator</span></span>'
                + '<span id="tm-status-assistant" class="text-[11px] ' + statusCls + '">' + statusText + '</span></div>'
                + '<div class="text-[11px] text-slate-400 mt-1">Runs on: ' + esc(seatBrainChainText('Assistant')) + '</div>'
                + '<div class="text-[11px] text-slate-400 mt-1">Assistant runs its assigned primary brain first; the picker below is only an optional own-key choice.</div>'
                + '<div class="text-[11px] text-slate-500 mt-1">' + esc(ownLegStateText(own, m.model)) + '</div>'
                + '<div class="flex space-x-2 mt-2"><input type="password" id="tm-key-assistant" name="tm-key-assistant" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Assistant own API key" placeholder="' + (own.key ? 'Saved - paste to replace' : 'Paste Assistant\'s free key') + '" class="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-[11px] text-slate-200 font-mono focus:outline-none focus:border-indigo-500">'
                + '<select id="tm-model-assistant" aria-label="Assistant own-key brain (optional)" class="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500">'
                + teammateModelOptions(own.model || m.model) + '</select>'
                + '<button onclick="saveAssistantBrainFromRow()" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg text-[11px] font-semibold">Save</button>'
                + '<button onclick="clearTeammateBrain(\'Assistant\')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-lg text-[11px] font-semibold border border-slate-700">Clear</button>'
                + '<button onclick="testAssistantBrainFromRow()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-lg text-[11px] font-semibold border border-slate-700">Test</button></div></div>';
        }
        function renderTeammateBrains() {
            var list = document.getElementById('teammate-brains-list');
            if (!list) return;
            var rows = appState.teammates.filter(function (m) { return m.name !== 'Assistant'; }).map(function (m) { var i = appState.teammates.indexOf(m);
                var own = getTeammateBrain(m.name);
                var status = teammateKeyStatus(m.name);
                var statusText = status === 'own' ? 'Own key saved' : (status === 'shared' ? 'Using the shared key' : 'No key — blocked until a key is saved');
                var statusCls = status === 'none' ? 'text-red-400' : 'text-emerald-400';
                return '<div class="bg-slate-900 border border-slate-800 rounded-lg p-3 mb-2">'
                    + '<div class="flex items-center justify-between"><span class="text-xs font-bold text-white">' + esc(m.name) + ' <span class="text-slate-400 font-normal">(' + esc(m.role || '') + ')</span></span>'
                    + '<span id="tm-status-' + i + '" class="text-[11px] ' + statusCls + '">' + statusText + '</span></div>'
                    + '<div class="text-[11px] text-slate-400 mt-1">Runs on: ' + esc(seatBrainChainText(m.name)) + '</div>'
                    + '<div class="text-[11px] text-slate-400 mt-1">' + esc(m.name) + ' runs the assigned primary brain first; the picker below is only an optional own-key choice.</div>'
                    + '<div class="text-[11px] text-slate-500 mt-1">' + esc(ownLegStateText(own, m.model)) + '</div>'
                    + '<div class="flex space-x-2 mt-2"><input type="password" id="tm-key-' + i + '" name="tm-key-' + i + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Teammate own API key" placeholder="' + (own.key ? 'Saved - paste to replace' : 'Paste ' + esc(m.name) + '\'s free key') + '" class="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-[11px] text-slate-200 font-mono focus:outline-none focus:border-indigo-500">'
                    + '<select id="tm-model-' + i + '" aria-label="' + esc(m.name) + ' own-key brain (optional)" class="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500">'
                    + teammateModelOptions(own.model || m.model || '') + '</select>'
                    + '<button onclick="saveTeammateBrainFromRow(' + i + ')" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg text-[11px] font-semibold">Save</button>'
                    + '<button onclick="clearTeammateBrain(appState.teammates[' + i + '].name)" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-lg text-[11px] font-semibold border border-slate-700">Clear</button>'
                    + '<button onclick="testTeammateBrainFromRow(' + i + ')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-lg text-[11px] font-semibold border border-slate-700">Test</button></div></div>';
            });
            list.innerHTML = assistantBrainRow() + rows.join('');
        }
        async function saveAssistantBrainFromRow() {
            var keyEl = document.getElementById('tm-key-assistant');
            var modelEl = document.getElementById('tm-model-assistant');
            try {
                var result = await saveTeammateBrain('Assistant', keyEl ? keyEl.value : '', modelEl ? modelEl.value : '');
                logActivity('Assistant\'s own key saved.' + vaultStatusSuffix(result), 'success');
                renderTeammateBrains();
            } catch (e) {
                logActivity('Assistant\'s key was not saved — the secure vault is unavailable. Your typed key stays in the box.', 'error');
            }
        }
        async function testAssistantBrainFromRow() {
            var statusEl = document.getElementById('tm-status-assistant');
            if (statusEl) { statusEl.innerText = 'Testing…'; statusEl.className = 'text-[11px] text-slate-400'; }
            var answered = await testTeammateBrain('Assistant');
            if (statusEl) {
                statusEl.innerText = answered === 'nokey' ? 'No key saved yet' : ((answered && !answered.failed) ? ('Works — ' + brainDisplayName(answered.provider || answered) + ' answered' + (answered.fallback ? ' (backup — first brain did not answer)' : '')) : ((answered && answered.message) || 'Did not answer — try again'));
                statusEl.className = 'text-[11px] ' + (answered && answered !== 'nokey' && !answered.failed ? 'text-emerald-400' : 'text-red-400');
            }
            logActivity('Assistant\'s key test: ' + (answered === 'nokey' ? 'no key saved' : ((answered && !answered.failed) ? ('works (' + brainDisplayName(answered.provider || answered) + (answered.fallback ? ', fallback' : '') + ' answered)') : 'rejected')) + '.', answered && answered !== 'nokey' && !answered.failed ? 'success' : 'error');
        }
        async function saveTeammateBrainFromRow(i) {
            var m = appState.teammates[i];
            if (!m) return;
            var keyEl = document.getElementById('tm-key-' + i);
            var modelEl = document.getElementById('tm-model-' + i);
            try {
                var result = await saveTeammateBrain(m.name, keyEl ? keyEl.value : '', modelEl ? modelEl.value : '');
                logActivity(m.name + '\'s own key saved.' + vaultStatusSuffix(result), 'success');
                renderTeammateBrains();
            } catch (e) {
                logActivity(m.name + '\'s key was not saved — the secure vault is unavailable. Your typed key stays in the box.', 'error');
            }
        }
        async function testTeammateBrainFromRow(i) {
            var m = appState.teammates[i];
            if (!m) return;
            var statusEl = document.getElementById('tm-status-' + i);
            if (statusEl) { statusEl.innerText = 'Testing…'; statusEl.className = 'text-[11px] text-slate-400'; }
            var answered = await testTeammateBrain(m.name);
            if (statusEl) {
                statusEl.innerText = answered === 'nokey' ? 'No key saved yet' : ((answered && !answered.failed) ? ('Works — ' + brainDisplayName(answered.provider || answered) + ' answered' + (answered.fallback ? ' (backup — first brain did not answer)' : '')) : ((answered && answered.message) || 'Did not answer — try again'));
                statusEl.className = 'text-[11px] ' + (answered && answered !== 'nokey' && !answered.failed ? 'text-emerald-400' : 'text-red-400');
            }
            logActivity(m.name + '\'s key test: ' + (answered === 'nokey' ? 'no key saved' : ((answered && !answered.failed) ? ('works (' + brainDisplayName(answered.provider || answered) + (answered.fallback ? ', fallback' : '') + ' answered)') : 'rejected')) + '.', answered && answered !== 'nokey' && !answered.failed ? 'success' : 'error');
        }


        function loadBrainConfig() {
            const brain = getBrainConfig();
            const keyEl = document.getElementById('brain-api-key');
            const modelEl = document.getElementById('brain-model-select');
            const statusEl = document.getElementById('brain-status-line');
            if (keyEl) keyEl.value = ''; // saved key never repopulated into DOM; empty Save keeps it, Clear Key removes it
            if (modelEl) modelEl.value = brain.model || DEFAULT_MODEL;
            if (modelEl && !modelEl.value) modelEl.value = DEFAULT_MODEL;
            appState.apiKey = brain.key || '';
            appState.defaultModel = brain.model || DEFAULT_MODEL;
            const headerEl = document.getElementById('header-model-display');
            // Header names the model routing will actually try first:
            // a saved NVIDIA key routes NVIDIA-first (Operator primary),
            // not the Gemini default-model slot.
            if (headerEl) headerEl.innerText = getNvidiaConfig().key ? 'NVIDIA brain' : (brain.key ? 'Gemini backup' : 'Team brain');
            if (statusEl) statusEl.innerText = brain.key ? 'Gemini backup key saved in this browser.' : 'No key saved in this browser yet.';
            const provider = preferredBrainProvider(brain);
            const provEl = document.getElementById('brain-provider-select');
            if (provEl) provEl.value = provider;
            const prefNote = document.getElementById('preferred-brain-note');
            if (prefNote) prefNote.innerText = (brain.providerExplicit && provider === 'gemini')
                ? 'Gemini backup is your saved choice and was kept. NVIDIA brain is still tried first; Gemini is used if NVIDIA does not answer. NVIDIA brain is the recommended default — switch anytime.'
                : (brain.providerExplicit && provider === 'metamuse')
                ? 'An older saved brain choice was found. NVIDIA brain is tried first, then the Gemini backup. Pick NVIDIA or Gemini above to update it.'
                : 'NVIDIA brain is the recommended default and is tried first, with Gemini as automatic backup. For unlimited Testing Room builds, bring your own Gemini, Grok, or NVIDIA key (subject to your AI provider\'s own usage limits and charges).';
            const mm = getMetaMuseConfig();
            const mmKeyEl = document.getElementById('metamuse-api-key');
            if (mmKeyEl) mmKeyEl.value = '';
            const mmStatusEl = document.getElementById('metamuse-status-line');
            if (mmStatusEl) mmStatusEl.innerText = mm.key ? 'An older optional key is saved in this browser; it is no longer used.' : '';
            const nv = getNvidiaConfig();
            const nvKeyEl = document.getElementById('nvidia-api-key');
            if (nvKeyEl) nvKeyEl.value = '';
            const nvStatusEl = document.getElementById('nvidia-status-line');
            if (nvStatusEl) nvStatusEl.innerText = nv.key ? 'NVIDIA key saved in this browser.' : 'No NVIDIA key saved in this browser yet.';
            const badgeEl = document.getElementById('brain-provider-badge');
            var firstRoute = nv.key ? 'nvidia' : provider;
            if (badgeEl) badgeEl.innerText = firstRoute === 'metamuse' ? 'Meta own-key brain' : (firstRoute === 'nvidia' ? 'NVIDIA brain' : 'Gemini backup');
            renderBrainFallbackStatus();
            renderTeammateBrains();
        }

        // Round 24: keys at a glance + which brain answered last.
        function renderBrainFallbackStatus() {
            var el = document.getElementById('brain-fallback-status');
            if (!el) return;
            var g = getBrainConfig();
            var mm = getMetaMuseConfig();
            var nv = getNvidiaConfig();
            var line = window.__IDIRECTOR_SERVER_BRAIN__ ? 'Active brain: NVIDIA, with Gemini backup.' : ('NVIDIA key: ' + (nv.key ? 'saved' : 'not saved') + ' · Gemini key: ' + (g.key ? 'saved' : 'not saved'));
            if (typeof lastWorkingBrain !== 'undefined' && lastWorkingBrain) line += ' · Last brain that answered: ' + brainDisplayName(lastWorkingBrain);
            el.innerText = line;
            try { if (window.__updateBrainBadge) __updateBrainBadge(); } catch (e) {}
        }

        async function saveApiKey() {
            const typed = document.getElementById('brain-api-key').value.trim();
            const model = document.getElementById('brain-model-select').value || DEFAULT_MODEL;
            const statusEl = document.getElementById('brain-status-line');
            let result;
            try {
                result = await vaultSaveKey('GEMINI_API_KEY', 'Operator', typed, BRAIN_LS_KEY);
            } catch (e) {
                if (statusEl) statusEl.innerText = 'Key not saved — the secure vault is unavailable. Your typed key stays in the box.';
                logActivity('Gemini key was not saved: secure vault unavailable.', 'error');
                return;
            }
            const key = result.key || getBrainConfig().key || '';
            writeBrainMeta(BRAIN_LS_KEY, { key: '', keyInVault: 'GEMINI_API_KEY', model: model, provider: getBrainConfig().provider || undefined, providerExplicit: getBrainConfig().providerExplicit ? true : undefined });
            appState.apiKey = key;
            appState.defaultModel = model;
            if (statusEl) statusEl.innerText = key ? ('Gemini backup key saved in this browser.' + vaultStatusSuffix(result)) : 'No key saved in this browser yet.';
            logActivity('Gemini brain configuration saved successfully.', 'success');
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            alert('API Key saved successfully!');
            renderBrainFallbackStatus();
        }

        async function clearApiKey() {
            try {
                if (!window.BrainVault || !BrainVault.clear) throw new Error('vault-unavailable');
                await BrainVault.clear('GEMINI_API_KEY', 'Operator');
            } catch (e) {
                const failEl = document.getElementById('brain-status-line');
                if (failEl) failEl.innerText = 'Key not removed — the secure vault is unavailable, so nothing was cleared. Your key stays in the box.';
                logActivity('Gemini key was not removed: secure vault unavailable.', 'error');
                return;
            }
            const model = document.getElementById('brain-model-select').value || appState.defaultModel || DEFAULT_MODEL;
            writeBrainMeta(BRAIN_LS_KEY, { key: '', model: model, provider: getBrainConfig().provider || undefined, providerExplicit: getBrainConfig().providerExplicit ? true : undefined });
            document.getElementById('brain-api-key').value = '';
            appState.apiKey = '';
            appState.defaultModel = model;
            const statusEl = document.getElementById('brain-status-line');
            if (statusEl) statusEl.innerText = 'Key removed. Your brain choice is preserved.';
            logActivity('API key cleared. Current model preserved.', 'info');
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            alert('API key cleared. Selected model was preserved.');
            renderBrainFallbackStatus();
        }

        async function testGeminiKey() {
            const statusEl = document.getElementById('brain-status-line');
            const g = getBrainConfig();
            const model = g.model || DEFAULT_MODEL;
            const typed = (document.getElementById('brain-api-key').value || '').trim();
            if (!g.key) { if (statusEl) statusEl.innerText = 'No Gemini key saved yet — paste and Save first.'; return; }
            if (typed && typed !== g.key) { if (statusEl) statusEl.innerText = 'Save first — Test checks the saved Gemini key.'; return; }
            if (statusEl) statusEl.innerText = 'Testing the Gemini backup…';
            try {
                // Exact Gemini slot only through brainGenerate, so an
                // empty reply rejects and no NVIDIA/Meta leg can mask
                // a dead Gemini key. Observe-only: proving the
                // fallback must not replace NVIDIA Active badge state.
                await brainGenerate('Reply with the single word ok.',
                    { key: g.key, model: model, provider: 'gemini', exactProvider: true,
                      maxProviders: 1, timeoutMs: 45000, brainStatusHint: 'none' });
                if (statusEl) statusEl.innerText = 'Works — the Gemini backup answered on its own.';
                logActivity('Gemini fallback key test: works — the Gemini backup answered.', 'success');
                renderBrainFallbackStatus();
            } catch (e) {
                var __cls = classifyBrainError('gemini', e); if (statusEl) statusEl.innerText = __cls.message;
                logActivity('Gemini fallback key test: ' + __cls.kind + ' — ' + __cls.message, 'error');
            }
        }

        function updateDefaultModel(modelVal) {
            if (!/^gemini-[\w.-]+$/i.test(modelVal || '')) modelVal = DEFAULT_MODEL;
            appState.defaultModel = modelVal;
            const brain = getBrainConfig();
            writeBrainMeta(BRAIN_LS_KEY, { key: '', keyInVault: 'GEMINI_API_KEY', model: modelVal, provider: brain.provider || undefined, providerExplicit: brain.providerExplicit ? true : undefined });
            try { loadBrainConfig(); } catch (e) {}
            const statusEl = document.getElementById('brain-status-line');
            if (statusEl && brain.key) statusEl.innerText = 'Gemini backup key saved in this browser.';
            logActivity('Gemini backup choice saved.', 'success');
        }

        // Brain provider switch
        function setBrainProvider(provider) {
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            if (['gemini', 'metamuse', 'nvidia'].indexOf(provider) === -1) provider = 'nvidia';
            var brain = getBrainConfig();
            writeBrainMeta(BRAIN_LS_KEY, { key: '', keyInVault: 'GEMINI_API_KEY', model: brain.model || DEFAULT_MODEL, provider: provider, providerExplicit: true });
            loadBrainConfig();
            logActivity('Brain provider switched to ' + (provider === 'metamuse' ? 'Meta Muse — optional, paid per use (last resort)' : (provider === 'nvidia' ? 'NVIDIA (free via build.nvidia.com)' : 'Gemini')) + '.' + ((provider !== 'nvidia' && getNvidiaConfig().key) ? ' A saved NVIDIA key still routes the team NVIDIA-first, with Gemini as the overall fallback.' : ''), 'info');
        }
        // ---------- Brain fallback (round 24) ----------
        // The Director's words: "i want it to run on the key that works
        // regardless so it can fix itself." The app tries the preferred
        // brain first; if that call fails for ANY reason (network error,
        // non-OK status, empty reply), it tries the other providers that
        // have a key saved, in the order NVIDIA, Gemini, Meta Muse —
        // skipping the provider that just failed and any provider with
        // no key. The first one that answers does the work. Never
        // silently pretend the preferred brain answered: a fallback is
        // logged to Activity and named in the Operator's report.
        var lastWorkingBrain = null;
        var lastBrainFallback = null;
        function brainDisplayName(provider) {
            return provider === 'metamuse' ? 'Meta Muse' : (provider === 'nvidia' ? 'NVIDIA' : (provider === 'gemini' ? 'Gemini' : 'Unknown brain'));
        }
        function classifyBrainError(provider, err) {
            var msg = String((err && err.message) || err || '');
            var name = provider === 'nvidia' ? 'NVIDIA' : (provider === 'metamuse' ? 'Meta Muse' : 'Gemini');
            var statusMatch = msg.match(/\b(400|401|403|404|408|409|413|429|500|502|503|504)\b/);
            var status = statusMatch ? Number(statusMatch[1]) : 0;
            var lower = msg.toLowerCase();
            // Relay origin block, readable form: worker/nvidia-relay.js answers
            // 403 {"error":"Origin not allowed."} BEFORE any key is forwarded.
            if (provider === 'nvidia' && status === 403 && lower.indexOf('origin not allowed') !== -1) {
                return { kind: 'relay-origin', keyChecked: false, message: 'Blocked by the iDIRECTOR relay — it does not allow this app address, so your key was never checked. This is not a key problem. Open iDIRECTOR at getidirector.com; in the Android app this means the relay allowlist still needs the app address added.' };
            }
            // Relay origin block, browser form: the 403 carries no CORS header
            // for a disallowed origin, so fetch rejects as a network/CORS error
            // and the body is unreadable. Offline looks the same, so say both —
            // never claim the key was rejected.
            if (provider === 'nvidia' && (lower.indexOf('failed to fetch') !== -1 || lower.indexOf('networkerror') !== -1 || lower.indexOf('load failed') !== -1)) {
                return { kind: 'relay-unreachable-or-origin', keyChecked: false, message: 'Could not reach the iDIRECTOR relay from this app address — either you are offline, or the relay is blocking this address (origin). Your key was not checked and was not rejected. Check your connection, or open iDIRECTOR at getidirector.com.' };
            }
            if (lower.indexOf('server_brain_not_configured') !== -1 || lower.indexOf('server brain key is not set') !== -1) {
                return { kind: 'server-brain-not-configured', keyChecked: false, message: 'The brain is not set up yet, so no key was checked. Add your own free NVIDIA key, or try again later.' };
            }
            if (lower.indexOf('server_brain_disabled') !== -1 || lower.indexOf('server brain is off') !== -1) {
                return { kind: 'server-brain-off', keyChecked: false, message: 'The brain is switched off, so no key was checked. Add your own free NVIDIA key to keep working.' };
            }
            if (provider === 'nvidia' && status === 400 && lower.indexOf('model not allowed') !== -1) {
                return { kind: 'relay-model', keyChecked: false, message: 'That model is not allowed, so your key was not checked. Pick the recommended NVIDIA brain and Test again.' };
            }
            // Provider auth: the provider itself refused the key. This is the
            // ONLY branch that may say "check the key".
            if (status === 401 || (status === 403 && /invalid|unauthor|auth|api.?key|permission|forbidden/.test(lower)) || lower.indexOf('api key needed') !== -1 || lower.indexOf('api_key_invalid') !== -1) {
                return { kind: 'provider-auth', keyChecked: true, message: name + ' rejected the saved key (' + (status || 401) + ') — check the key was copied whole, with no extra spaces, then Save and Test again.' };
            }
            if (status === 429 || lower.indexOf('rate limit') !== -1 || lower.indexOf('quota') !== -1) {
                return { kind: 'rate-limit', keyChecked: true, message: name + ' is rate-limiting right now (429) — the key itself was not rejected. Wait a minute and Test again.' };
            }
            // Network before 5xx: provider wrappers flatten a fetch rejection
            // to "<Provider> 500: Failed to fetch".
            if (lower.indexOf('failed to fetch') !== -1 || lower.indexOf('networkerror') !== -1 || lower.indexOf('load failed') !== -1) {
                return { kind: 'network', keyChecked: false, message: 'Could not reach ' + name + ' — check your connection. Your key was not checked and was not rejected.' };
            }
            if (status >= 500) {
                return { kind: 'provider-or-relay-server', keyChecked: false, message: (provider === 'nvidia' ? 'The relay or NVIDIA' : name) + ' had a server error (' + status + '), so this Test proves nothing about your key. Try again in a few minutes.' };
            }
            if (lower.indexOf('timed out') !== -1 || lower.indexOf('timeout') !== -1 || lower.indexOf('aborted') !== -1) {
                return { kind: 'timeout', keyChecked: false, message: name + ' did not answer in time, so this Test proves nothing about your key. Try again.' };
            }
            return { kind: 'unknown', keyChecked: false, message: name + ' did not answer this Test, and the error does not prove the key is bad. Try again; if it keeps failing, then re-check the saved key.' };
        }
        function savedBrainKeyFor(provider) {
            if (provider === 'metamuse') { var mm = getMetaMuseConfig(); return mm.key ? { key: mm.key, model: mm.model || METAMUSE_DEFAULT_MODEL, provider: 'metamuse' } : null; }
            if (provider === 'nvidia') { var nv = getNvidiaConfig(); return nv.key ? { key: nv.key, model: nv.model || NVIDIA_DEFAULT_MODEL, provider: 'nvidia' } : null; }
            var g = getBrainConfig(); return g.key ? { key: g.key, model: g.model || DEFAULT_MODEL, provider: 'gemini' } : null;
        }
        function hasAnyBrainKey() {
            return !!(savedBrainKeyFor('gemini') || savedBrainKeyFor('metamuse') || savedBrainKeyFor('nvidia'));
        }
        async function callBrainProvider(provider, prompt, keyObj) {
            if (provider === 'metamuse') return metamuseGenerate(prompt, keyObj);
            if (provider === 'nvidia') return nvidiaGenerate(prompt, keyObj);
            return geminiGenerate(prompt, keyObj);
        }
        function fallbackReportSuffix() {
            var fb = (typeof lastBrainFallback !== 'undefined') ? lastBrainFallback : null;
            if (!fb || !fb.answered || !fb.preferred || fb.answered === fb.preferred) return '';
            return ' — ' + brainDisplayName(fb.answered) + ' answered, ' + brainDisplayName(fb.preferred) + ' did not.';
        }
        async function brainGenerate(prompt, brainOverride) {
            window.__brainLastActivityAt = Date.now();
            var seat = (brainOverride && brainOverride.seat) || '';
            var seatProvider = (brainOverride && brainOverride.provider) ? brainOverride.provider : preferredBrainProvider();
            if (seatProvider === 'deepseek') {
                seatProvider = 'gemini';
                if (brainOverride) brainOverride = Object.assign({}, brainOverride, { key: '', provider: 'gemini' });
            }
            /* Brain law (fixed leg order, routeOrder cannot reorder it):
               NVIDIA primary (seat model; Operator/Assistant pinned to
               nemotron-3.5-super-vl) -> NVIDIA secondary (seat's named
               secondary model, same shared key) -> Gemini overall
               fallback (gemini-3.5-flash-lite slot) -> optional own
               key last. Shared Meta is never a leg; Meta answers only
               as a seat's own key or the user's selected brain, last.
               exactProvider pins the call to the one named slot. */
            var legs = [];
            var __pushLeg = function (provider, key, model, leg) {
                if (!key || !provider) return;
                if (/kimi/i.test(String(model || ''))) return; /* Kimi out (Dec 19): never a leg, even from saved config */
                var m = model || defaultModelForProvider(provider);
                if (legs.some(function (l) { return l.provider === provider && l.key === key && l.model === m; })) return;
                legs.push({ provider: provider, key: key, model: m, leg: leg });
            };
            if (brainOverride && brainOverride.exactProvider) {
                __pushLeg(seatProvider, brainOverride.key, brainOverride.model, 'exact');
            } else {
                var __nvShared = savedBrainKeyFor('nvidia');
                if (__nvShared) {
                    var __seatRow = seat ? (appState.teammates || []).find(function (m) { return m.name === seat; }) : null;
                    var __primary = (brainOverride && brainOverride.primaryModel && NVIDIA_MODELS.indexOf(brainOverride.primaryModel) >= 0)
                        ? brainOverride.primaryModel
                        : (seat === 'Operator' || seat === 'Assistant')
                        ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
                        : (brainOverride && brainOverride.provider === 'nvidia' && brainOverride.source !== 'own' && NVIDIA_MODELS.indexOf(brainOverride.model) >= 0)
                            ? brainOverride.model
                            : (__seatRow && NVIDIA_MODELS.indexOf(__seatRow.model) >= 0) ? __seatRow.model : __nvShared.model;
                    __pushLeg('nvidia', __nvShared.key, __primary, 'nvidia_primary');
                    var __secondary = (brainOverride && brainOverride.secondaryModel && NVIDIA_MODELS.indexOf(brainOverride.secondaryModel) >= 0)
                        ? brainOverride.secondaryModel
                        : (seat && SEAT_SECONDARY_MODEL[seat]) || (__primary !== NVIDIA_DEFAULT_MODEL ? NVIDIA_DEFAULT_MODEL : null);
                    if (__secondary && __secondary !== __primary) __pushLeg('nvidia', __nvShared.key, __secondary, 'nvidia_secondary');
                }
                var __gemShared = savedBrainKeyFor('gemini');
                if (__gemShared) __pushLeg('gemini', __gemShared.key, __gemShared.model, 'gemini');
                else if (brainOverride && brainOverride.provider === 'gemini' && brainOverride.source !== 'own')
                    __pushLeg('gemini', brainOverride.key, brainOverride.model, 'gemini');
                var __own = seat ? getTeammateBrain(seat) : null;
                if (__own && __own.key && __own.provider !== 'deepseek' && String(__own.model || '').indexOf('deepseek/') !== 0) {
                    var __ownProv = __own.provider || providerForModel(__own.model || '');
                    __pushLeg(__ownProv, __own.key, __own.model || defaultModelForProvider(__ownProv), 'own');
                } else if (brainOverride && brainOverride.key && (brainOverride.source === 'own' || seatProvider === 'metamuse')) {
                    __pushLeg(seatProvider, brainOverride.key, brainOverride.model, 'own');
                } else if (!seat && seatProvider === 'metamuse') {
                    var __mmShared = savedBrainKeyFor('metamuse');
                    if (__mmShared) __pushLeg('metamuse', __mmShared.key, __mmShared.model, 'own');
                }
            }
            var preferred = legs.length ? legs[0].provider : seatProvider;
            var providerTimeoutMs = (brainOverride && brainOverride.timeoutMs) || 0;
            var totalTimeoutMs = (brainOverride && brainOverride.totalTimeoutMs) || 0; /* Finn latency: whole chain capped, not per-leg only */
            var maxProviders = (brainOverride && brainOverride.maxProviders) || 0;
            if (maxProviders && !(brainOverride && brainOverride.exactProvider)) {
                /* A legacy provider cap (chunk maxProviders:2, build
                   maxProviders:3) must never dead-end a law leg:
                   secondary, Gemini overall, and own-last all stay
                   reachable. Only exactProvider pins one slot. */
                maxProviders = Math.max(maxProviders, legs.length);
            }
            var tried = [];
            var lastErr = null;
            var __tStart = Date.now();
            /* 108n transient brain failure: one bounded whole-chain
               retry when a leg failed transiently (429/5xx/timeout/
               empty/network), never per-leg hammering and never for
               an exact pinned slot or a pure auth/config failure.
               Every attempt records its own leg receipts; the total
               cap still bounds both attempts together. */
            var __legErrors108 = [];
            for (var __chainAttempt = 0; __chainAttempt < 2; __chainAttempt++) {
            tried = []; __legErrors108 = [];
            for (var i = 0; i < legs.length; i++) {
                if (maxProviders && tried.length >= maxProviders) break;
                var legObj = legs[i];
                var prov = legObj.provider;
                var __remainingTotal = totalTimeoutMs ? totalTimeoutMs - (Date.now() - __tStart) : 0;
                if (totalTimeoutMs && __remainingTotal <= 1000) { lastErr = new Error('Brain total cap ' + Math.round(totalTimeoutMs / 1000) + 's reached before ' + brainDisplayName(prov) + ' leg; terminal, no silent hang.'); break; }
                var legTimeoutMs = providerTimeoutMs ? Math.min(providerTimeoutMs, totalTimeoutMs ? __remainingTotal : providerTimeoutMs) : (totalTimeoutMs ? __remainingTotal : 0);
                /* Finn budget (Dec 19): per-leg caps with a RESERVED
                   Gemini leg. A slow/dead first leg (Laguna coding
                   streamed 0 chars in run32 + Stage1 runs 1-2, Gemini
                   got ~6s) must not eat the total and starve fallback.
                   Reserves inside the total: Gemini >=60s (or
                   geminiReserveMs), NVIDIA secondary >=45s, own >=30s.
                   Explicit legCapMs per leg wins over providerTimeoutMs. */
                var __legCaps = (brainOverride && brainOverride.legCapMs) || {};
                var __reserveFor = function (l) {
                    if (l.leg === 'gemini') return (brainOverride && brainOverride.geminiReserveMs) || 60000;
                    if (l.leg === 'nvidia_secondary') return 45000;
                    if (l.leg === 'own') return 30000;
                    return 30000;
                };
                if (__legCaps[legObj.leg]) legTimeoutMs = Math.min(__legCaps[legObj.leg], totalTimeoutMs ? __remainingTotal : __legCaps[legObj.leg]);
                if (totalTimeoutMs && i < legs.length - 1) {
                    var __reserve = 0;
                    for (var __ri = i + 1; __ri < legs.length; __ri++) __reserve += __reserveFor(legs[__ri]);
                    /* Short calls (Assistant/Devon 75s total): reserves
                       scale inside the total instead of starving the
                       primary to a 10s cap (run1 evidence). */
                    var __reserveCap = Math.floor(totalTimeoutMs * 0.65);
                    if (__reserve > __reserveCap) __reserve = __reserveCap;
                    legTimeoutMs = Math.max(10000, Math.min(legTimeoutMs || __remainingTotal, __remainingTotal - __reserve));
                }
                var __ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
                try { if (__ac && window.OrderControl && OrderControl.currentOrder()) OrderControl.registerAbort(null, OrderControl.currentOrder().orderId, __ac); } catch (eAb) {}
                if (window.OrderControl && OrderControl.currentOrder() && OrderControl.currentOrder().cancelled) { if (__ac) try { __ac.abort(); } catch (eAb2) {} throw new Error('Order stopped'); }
                var __legChars = 0, __legFirstTokenAt = 0, __legLastProgressAt = Date.now();
                var keyObj = { key: legObj.key, model: legObj.model, provider: prov,
                    signal: __ac ? __ac.signal : undefined,
                    maxTokens: (brainOverride && brainOverride.maxTokens) || 0,
                    reasoningBudget: (brainOverride && brainOverride.reasoningBudget) || 0,
                    onProgress: function (chars) {
                        __legChars = chars || 0;
                        if (__legChars > 0 && !__legFirstTokenAt) __legFirstTokenAt = Date.now();
                        __legLastProgressAt = Date.now();
                        window.__brainLastActivityAt = Date.now();
                        if (brainOverride && brainOverride.onProgress) { try { brainOverride.onProgress({ provider: prov, model: legObj.model, leg: legObj.leg, chars: chars, elapsedMs: Date.now() - __tStart }); } catch (e) {} }
                    } };
                tried.push(brainDisplayName(prov));
                window.__brainLastActivityAt = Date.now();
                var __t0 = Date.now();
                var __recordLegReceipt = function (ok, err, chars) {
                    var __errStatus = err ? (String(err.message || err).match(/\b(401|403|404|408|409|422|429|500|502|503|504)\b/) || [])[1] : null;
                    var rec = { provider: prov, model: legObj.model, leg: legObj.leg, seat: seat,
                        file: (brainOverride && brainOverride.chunkFile) || null, ok: !!ok,
                        status: ok ? 200 : (__errStatus ? Number(__errStatus) : null),
                        finish_reason: keyObj.__finishReason || null,
                        answer_nonempty: (chars || 0) > 0,
                        error: err ? String(err.message || err).slice(0, 300) : null,
                        attempt: __chainAttempt + 1,
                        latencyMs: Date.now() - __t0, latency_ms: Date.now() - __t0, responseChars: chars || 0,
                        firstTokenMs: __legFirstTokenAt ? (__legFirstTokenAt - __t0) : null,
                        capMs: legTimeoutMs || null, at: new Date().toISOString() };
                    try {
                        if (!window.__brainLegReceipts) window.__brainLegReceipts = [];
                        window.__brainLegReceipts.push(rec);
                        if (window.__brainLegReceipts.length > 300) window.__brainLegReceipts = window.__brainLegReceipts.slice(-300);
                        var __ll = JSON.parse(localStorage.getItem('idirector-brain-leg-receipts-v1') || '[]');
                        __ll.push(rec);
                        localStorage.setItem('idirector-brain-leg-receipts-v1', JSON.stringify(__ll.slice(-200)));
                    } catch (e) {}
                    if (brainOverride && brainOverride.receiptBox) {
                        if (!brainOverride.receiptBox.legReceipts) brainOverride.receiptBox.legReceipts = [];
                        brainOverride.receiptBox.legReceipts.push(rec);
                    }
                    return rec;
                };
                try {
                    var __legTimer = null, __idleTimer = null;
                    var __firstTokenMs = (brainOverride && brainOverride.firstTokenMs && brainOverride.firstTokenMs[legObj.leg]) || 0;
                    var __idleMs = (brainOverride && brainOverride.idleMs && brainOverride.idleMs[legObj.leg]) || 0;
                    var __watchdog = new Promise(function (_, reject) {
                        var __abortLeg = function (msg) {
                            if (__ac) { try { __ac.abort(); } catch (e) {} } /* real abort, not race-only */
                            var err = new Error(msg); err.providerTimeout = true; reject(err);
                        };
                        if (legTimeoutMs) __legTimer = setTimeout(function () {
                            __abortLeg(brainDisplayName(prov) + ' ' + legObj.model + ' timed out after ' +
                                Math.round(legTimeoutMs / 1000) + 's (per-leg cap; aborted, routing to next leg).');
                        }, legTimeoutMs);
                        if (__firstTokenMs || __idleMs) {
                            var __tick = function () {
                                var __now = Date.now();
                                if (__firstTokenMs && !__legFirstTokenAt && __now - __t0 >= __firstTokenMs) {
                                    __abortLeg(brainDisplayName(prov) + ' ' + legObj.model + ' first-token timeout after ' +
                                        Math.round(__firstTokenMs / 1000) + 's (0 chars streamed; aborted, routing to next leg).');
                                    return;
                                }
                                if (__idleMs && __legFirstTokenAt && __now - __legLastProgressAt >= __idleMs) {
                                    __abortLeg(brainDisplayName(prov) + ' ' + legObj.model + ' idle timeout after ' +
                                        Math.round(__idleMs / 1000) + 's with no new chars (' + __legChars +
                                        ' chars streamed; aborted, routing to next leg).');
                                    return;
                                }
                                __idleTimer = setTimeout(__tick, 1000);
                            };
                            __idleTimer = setTimeout(__tick, 1000);
                        }
                    });
                    var text = (legTimeoutMs || __firstTokenMs || __idleMs)
                        ? await Promise.race([callBrainProvider(prov, prompt, keyObj), __watchdog])
                        : await callBrainProvider(prov, prompt, keyObj);
                    if (__legTimer) clearTimeout(__legTimer);
                    if (__idleTimer) clearTimeout(__idleTimer);
                    if (!text || !String(text).trim()) throw new Error(brainDisplayName(prov) + ' returned no text.');
                    var __observeOnly = !!(brainOverride && brainOverride.exactProvider && brainOverride.brainStatusHint === 'none');
                    if (!__observeOnly) lastWorkingBrain = prov;
                    var __okLeg = __recordLegReceipt(true, null, String(text).length);
                    window.__lastBrainReceipt = { provider: prov, model: legObj.model, leg: legObj.leg, seat: seat, file: (brainOverride && brainOverride.chunkFile) || null, preferred: preferred, fallback: i > 0 || !!(brainOverride && brainOverride.receiptFallback), fallbackReason: i > 0 && lastErr ? String(lastErr.message || lastErr) : '', tried: tried.slice(), latencyMs: Date.now() - __t0, totalLatencyMs: Date.now() - __tStart, responseChars: String(text).length, firstTokenMs: __okLeg.firstTokenMs, capMs: legTimeoutMs || null, legs: (brainOverride && brainOverride.receiptBox && brainOverride.receiptBox.legReceipts) ? brainOverride.receiptBox.legReceipts.slice() : [__okLeg], at: new Date().toISOString() };
                    if (brainOverride && brainOverride.receiptBox) brainOverride.receiptBox.receipt = window.__lastBrainReceipt;
                    try {
                        var __ledger = JSON.parse(localStorage.getItem('idirector-brain-receipts-v1') || '[]');
                        __ledger.push(window.__lastBrainReceipt);
                        localStorage.setItem('idirector-brain-receipts-v1', JSON.stringify(__ledger.slice(-50)));
                    } catch (e) {}
                    if (!__observeOnly && window.__recordBrainStatus) __recordBrainStatus((brainOverride && brainOverride.exactProvider) ? ((brainOverride.brainStatusHint === 'fallback') ? 'fallback' : 'active') : (i === 0 ? 'active' : 'fallback'), prov);
                    if (__observeOnly) {
                        /* receipt only; badge/fallback state untouched */
                    } else if (i > 0) {
                        lastBrainFallback = { preferred: preferred, answered: prov, tried: tried.slice(), reason: lastErr ? String(lastErr.message || lastErr) : '' };
                        try { logActivity('Brain fell back to ' + brainDisplayName(prov) + ' — ' + tried.slice(0, -1).join(', ') + ' did not answer.', 'info'); } catch (e) {}
                    } else {
                        lastBrainFallback = null;
                    }
                    return text;
                } catch (err) {
                    if (typeof __legTimer !== 'undefined' && __legTimer) clearTimeout(__legTimer);
                    if (typeof __idleTimer !== 'undefined' && __idleTimer) clearTimeout(__idleTimer);
                    window.__brainLastActivityAt = Date.now();
                    __recordLegReceipt(false, err, __legChars);
                    __legErrors108.push(err);
                    lastErr = err;
                }
            }
            var __transient108 = __legErrors108.some(function (e) {
                return /\b(408|425|429|5\d\d)\b|timed out|timeout|returned no text|returned empty|empty response|network|fetch failed|failed to fetch|overloaded|rate limit|temporarily|socket|econnreset/i.test(String(e && e.message || e)); /* 108n error class by status family, not enumerated codes */
            });
            var __authOnly108 = __legErrors108.length > 0 && __legErrors108.every(function (e) {
                return /\b(401|403|404)\b|api key|unauthorized|forbidden|model.*not found/i.test(String(e && e.message || e));
            });
            if (__chainAttempt === 0 && __transient108 && !__authOnly108
                && !(brainOverride && brainOverride.exactProvider)
                && (!totalTimeoutMs || totalTimeoutMs - (Date.now() - __tStart) > 5000)) {
                try { logActivity('Brain legs failed transiently — one bounded whole-chain retry.', 'info'); } catch (e) {}
                await new Promise(function (r) { setTimeout(r, 1200); });
                continue;
            }
            break;
            }
            if (!(brainOverride && brainOverride.exactProvider && brainOverride.brainStatusHint === 'none')) lastBrainFallback = null;
            if (window.__recordBrainStatus && !(brainOverride && brainOverride.exactProvider)) __recordBrainStatus('offline', preferred);
            if (tried.length === 0) {
                if (lastErr) throw lastErr;
                throw new Error(brainDisplayName(preferred) + ' 401: API key needed in Brain tab.');
            }
            throw new Error('Brain call failed: tried ' + tried.join(', ') + ' — none answered.' + (lastErr ? ' Last error: ' + (lastErr.message || String(lastErr)) : ''));
        }

        // Meta Muse provider actions (round 23)
        async function saveMetaMuseKey() {
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            const mm = getMetaMuseConfig();
            const typed = document.getElementById('metamuse-api-key').value.trim();
            const statusEl = document.getElementById('metamuse-status-line');
            let result;
            try {
                result = await vaultSaveKey('METAMUSE_API_KEY', 'Operator', typed, METAMUSE_LS_KEY);
            } catch (e) {
                if (statusEl) statusEl.innerText = 'Key not saved — the secure vault is unavailable. Your typed key stays in the box.';
                logActivity('Meta Muse key was not saved: secure vault unavailable.', 'error');
                return;
            }
            const key = result.key || mm.key || '';
            writeBrainMeta(METAMUSE_LS_KEY, { key: '', keyInVault: 'METAMUSE_API_KEY', model: mm.model || METAMUSE_DEFAULT_MODEL });
            if (statusEl) statusEl.innerText = key ? ('Meta own-key saved in this browser (last resort only).' + vaultStatusSuffix(result)) : 'No Meta Muse key saved in this browser yet.';
            logActivity('Meta Muse brain configuration saved successfully.', 'success');
            alert('Meta Muse key saved successfully!');
            renderBrainFallbackStatus();
        }
        async function clearMetaMuseKey() {
            try {
                if (!window.BrainVault || !BrainVault.clear) throw new Error('vault-unavailable');
                await BrainVault.clear('METAMUSE_API_KEY', 'Operator');
            } catch (e) {
                const failEl = document.getElementById('metamuse-status-line');
                if (failEl) failEl.innerText = 'Key not removed — the secure vault is unavailable, so nothing was cleared. Your key stays in the box.';
                logActivity('Meta Muse key was not removed: secure vault unavailable.', 'error');
                return;
            }
            const mm = getMetaMuseConfig();
            writeBrainMeta(METAMUSE_LS_KEY, { key: '', model: mm.model || METAMUSE_DEFAULT_MODEL });
            document.getElementById('metamuse-api-key').value = '';
            const statusEl = document.getElementById('metamuse-status-line');
            if (statusEl) statusEl.innerText = 'Meta Muse key removed.';
            logActivity('Meta Muse key cleared.', 'info');
            alert('Meta Muse key cleared.');
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            renderBrainFallbackStatus();
        }
        async function testMetaMuseKey() {
            const statusEl = document.getElementById('metamuse-status-line');
            if (statusEl) { statusEl.innerText = 'Testing…'; }
            try {
                await metamuseGenerate('Reply with the single word ok.');
                if (window.__recordBrainStatus) __recordBrainStatus('active', 'metamuse');
                if (statusEl) statusEl.innerText = 'Works — Meta own key accepted.';
                logActivity('Meta Muse key test: works.', 'success');
            } catch (e) {
                var __cls = classifyBrainError('nvidia', e); if (statusEl) statusEl.innerText = __cls.message;
                try { var __rec2 = JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null'); if (__rec2 && __rec2.engine === 'metamuse') localStorage.removeItem('idirector-brain-status-v1'); } catch (e2) {}
                logActivity('Meta Muse key test: ' + __cls.kind + ' — ' + __cls.message, 'error');
            }
        }
        async function metamuseGenerate(prompt, mmOverride) {
            const mm = (mmOverride && mmOverride.provider === 'metamuse') ? mmOverride : getMetaMuseConfig();
            if (!mm.key) {
                throw new Error('Meta Muse 401: API key needed in Brain tab.');
            }
            const model = mm.model || METAMUSE_DEFAULT_MODEL;
            try {
                const response = await fetch(METAMUSE_API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + mm.key },
                    body: JSON.stringify({ model: model, messages: [{ role: 'user', content: prompt }] })
                });
                if (!response.ok) {
                    const errText = await response.text();
                    throw new Error('Meta Muse ' + response.status + ': ' + (errText || response.statusText));
                }
                const data = await response.json();
                if (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
                    return data.choices[0].message.content;
                }
                throw new Error('Meta Muse 500: Invalid response structure received from API.');
            } catch (err) {
                let msg = err.message || String(err);
                if (msg.indexOf('Meta Muse ') !== 0) msg = 'Meta Muse 500: ' + msg;
                throw new Error(msg);
            }
        }

        // NVIDIA provider actions (round 25)
        async function saveNvidiaKey() {
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            const nv = getNvidiaConfig();
            const typed = document.getElementById('nvidia-api-key').value.trim();
            const statusEl = document.getElementById('nvidia-status-line');
            let result;
            try {
                result = await vaultSaveKey('NVIDIA_API_KEY', 'Operator', typed, NVIDIA_LS_KEY);
            } catch (e) {
                if (statusEl) statusEl.innerText = 'Key not saved — the secure vault is unavailable. Your typed key stays in the box.';
                logActivity('NVIDIA key was not saved: secure vault unavailable.', 'error');
                return;
            }
            const key = result.key || nv.key || '';
            writeBrainMeta(NVIDIA_LS_KEY, { key: '', keyInVault: 'NVIDIA_API_KEY', model: nv.model || NVIDIA_DEFAULT_MODEL });
            if (statusEl) statusEl.innerText = key ? ('NVIDIA key saved in this browser.' + vaultStatusSuffix(result)) : 'No NVIDIA key saved in this browser yet.';
            logActivity('NVIDIA brain configuration saved successfully.', 'success');
            alert('NVIDIA key saved successfully!');
            renderBrainFallbackStatus();
        }
        async function clearNvidiaKey() {
            try {
                if (!window.BrainVault || !BrainVault.clear) throw new Error('vault-unavailable');
                await BrainVault.clear('NVIDIA_API_KEY', 'Operator');
            } catch (e) {
                const failEl = document.getElementById('nvidia-status-line');
                if (failEl) failEl.innerText = 'Key not removed — the secure vault is unavailable, so nothing was cleared. Your key stays in the box.';
                logActivity('NVIDIA key was not removed: secure vault unavailable.', 'error');
                return;
            }
            const nv = getNvidiaConfig();
            writeBrainMeta(NVIDIA_LS_KEY, { key: '', model: nv.model || NVIDIA_DEFAULT_MODEL });
            document.getElementById('nvidia-api-key').value = '';
            const statusEl = document.getElementById('nvidia-status-line');
            if (statusEl) statusEl.innerText = 'NVIDIA key removed.';
            logActivity('NVIDIA key cleared.', 'info');
            alert('NVIDIA key cleared.');
            try { localStorage.removeItem('idirector-brain-status-v1'); } catch (e) {}
            renderBrainFallbackStatus();
        }
        async function testNvidiaKey() {
            const statusEl = document.getElementById('nvidia-status-line');
            if (statusEl) { statusEl.innerText = 'Testing…'; }
            try {
                await nvidiaGenerate('Reply with the single word ok.');
                if (window.__recordBrainStatus) __recordBrainStatus('active', 'nvidia');
                if (statusEl) statusEl.innerText = getNvidiaConfig().serverBrain ? 'Works — brain answering.' : 'Works — NVIDIA key accepted.';
                logActivity('NVIDIA key test: works.', 'success');
            } catch (e) {
                var __cls = classifyBrainError('metamuse', e); if (statusEl) statusEl.innerText = __cls.message;
                try { var __rec = JSON.parse(localStorage.getItem('idirector-brain-status-v1') || 'null'); if (__rec && __rec.engine === 'nvidia') localStorage.removeItem('idirector-brain-status-v1'); } catch (e2) {}
                logActivity('NVIDIA key test: ' + __cls.kind + ' — ' + __cls.message, 'error');
            }
        }
        async function nvidiaGenerate(prompt, nvOverride, nvRetried) {
            const nv = (nvOverride && nvOverride.provider === 'nvidia') ? nvOverride : getNvidiaConfig();
            if (!nv.key) {
                throw new Error('NVIDIA 401: API key needed in Brain tab.');
            }
            const model = nv.model || NVIDIA_DEFAULT_MODEL;
            try {
                // Round 26: ask for a streamed reply. The default NVIDIA
                // model is a reasoning model; an unbounded non-streamed
                // generation runs for minutes and dies inside the buffered
                // relay. Streaming through the app's own relay keeps long
                // calls alive chunk by chunk.
                // Round 27: the cap is 8192 tokens, shared between the
                // model's reasoning and its answer. At 4096 a big planning
                // call could spend the whole budget thinking and return
                // zero answer text (proven live Dec 2, fresh-app test).
                const payload = { model: model, messages: [{ role: 'user', content: prompt }], stream: true, max_tokens: (nv.maxTokens || 8192) };
                // Round 28: Nemotron models accept a reasoning budget.
                // Capping the thinking at ~1024 tokens makes the answer
                // start in seconds instead of after the whole budget is
                // spent reasoning (measured live Dec 2: first answer text
                // at 8.5s and a full file in 38s, vs zero answer at the
                // 8192 cap without it). Other models reject the parameter
                // outright (Mistral answers 400), so it is Nemotron-only.
                if (model.toLowerCase().indexOf('nemotron') !== -1) payload.reasoning_budget = Math.max(64, Math.min(nv.reasoningBudget || 1024, Math.floor(payload.max_tokens * 0.4))); /* Dec 19 Garage Ledger: reasoning must never eat whole reply (640 cap vs 1024 budget = empty answer) */
                const response = await fetch(NVIDIA_API_URL, {
                    method: 'POST', signal: nv.signal || undefined,
                    headers: (nv.key && nv.key !== 'SERVER-BRAIN') ? { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + nv.key, 'X-iDIRECTOR-Brain': 'byok' } : { 'Content-Type': 'application/json', 'X-iDIRECTOR-Brain': 'server' },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) {
                    const errText = await response.text();
                    throw new Error('NVIDIA ' + response.status + ': ' + (errText || response.statusText));
                }
                // Consume the server-sent-events stream: accumulate the
                // content deltas. reasoning_content is the model thinking
                // out loud — it is not the reply, so it is ignored.
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';
                let content = '';
                let finishReason = '';
                function handleSseLine(line) {
                    line = line.trim();
                    if (line.indexOf('data:') !== 0) return;
                    const payload = line.slice(5).trim();
                    if (!payload || payload === '[DONE]') return;
                    let chunk;
                    try { chunk = JSON.parse(payload); } catch (e) { return; }
                    const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
                    if (chunk.choices && chunk.choices[0] && chunk.choices[0].finish_reason) finishReason = chunk.choices[0].finish_reason;
                    if (delta && delta.content) { content += delta.content; if (nv.onProgress) nv.onProgress(content.length); }
                }
                for (;;) {
                    const readResult = await reader.read();
                    window.__brainLastActivityAt = Date.now();
                    if (readResult.done) break;
                    buffer += decoder.decode(readResult.value, { stream: true });
                    let nl;
                    while ((nl = buffer.indexOf('\n')) !== -1) {
                        handleSseLine(buffer.slice(0, nl));
                        buffer = buffer.slice(nl + 1);
                    }
                }
                buffer += decoder.decode();
                if (buffer) handleSseLine(buffer);
                if (content) {
                    nv.__finishReason = finishReason || null;
                    return content;
                }
                // Empty/all-reasoning draw: throw. brainGenerate owns
                // fallback (seat secondary, then Gemini, then own);
                // substituting the shared model here hid the seat's
                // secondary, broke exactProvider seat Tests, and made
                // the receipt name a model that never answered.
                nv.__finishReason = finishReason || 'unknown';
                    throw new Error('NVIDIA 500: Empty answer (finish_reason=' + (finishReason || 'unknown') + ', max_tokens=' + payload.max_tokens + ', reasoning_budget=' + (payload.reasoning_budget || 'none') + ') - routing to fallback.');
            } catch (err) {
                let msg = err.message || String(err);
                if (msg.indexOf('NVIDIA ') !== 0) msg = 'NVIDIA 500: ' + msg;
                throw new Error(msg);
            }
        }

        // Gemini API Caller
        async function geminiGenerate(prompt, brainOverride) {
            const brain = brainOverride || getBrainConfig();
            if (!brain.key) {
                throw new Error('Gemini 401: API key needed in Brain tab.');
            }
            const model = /^gemini-[\w.-]+$/i.test(brain.model || '') ? brain.model : DEFAULT_MODEL;
            const serverGemini = brain.key === 'SERVER-GEMINI';
            const url = serverGemini ? 'https://idirector-nvidia-relay.billywcfouts.workers.dev/gemini' : 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(brain.key);
            try {
                const response = await fetch(url, {
                    method: 'POST', signal: brain.signal || undefined,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(serverGemini ? { model: model, prompt: prompt, maxOutputTokens: (brain.maxTokens || 8192) } : { contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: (brain.maxTokens || 8192) } })
                });
                if (!response.ok) {
                    const errText = await response.text();
                    throw new Error('Gemini ' + response.status + ': ' + (errText || response.statusText));
                }
                if (!response.body || !response.body.getReader) {
                    const data = await response.json();
                    const parts0 = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
                    if (parts0) return parts0.map(function (p) { return p.text || ''; }).join('');
                    throw new Error('Gemini 500: Invalid response structure received from API.');
                }
                const reader = response.body.getReader(); const decoder = new TextDecoder();
                let buffer = '', content = '', rawAll = '';
                function handleGeminiLine(line) {
                    line = line.trim(); if (line.indexOf('data:') !== 0) return;
                    let chunk; try { chunk = JSON.parse(line.slice(5).trim()); } catch (e) { return; }
                    const __fr = chunk.candidates && chunk.candidates[0] && chunk.candidates[0].finishReason; if (__fr) brain.__finishReason = __fr;
                    const parts = chunk.candidates && chunk.candidates[0] && chunk.candidates[0].content && chunk.candidates[0].content.parts;
                    if (parts) { content += parts.map(function (p) { return p.text || ''; }).join(''); if (brain.onProgress) brain.onProgress(content.length); }
                }
                for (;;) {
                    const readResult = await reader.read();
                    window.__brainLastActivityAt = Date.now();
                    if (readResult.done) break;
                    var __dec = decoder.decode(readResult.value, { stream: true }); buffer += __dec; rawAll += __dec;
                    let nl; while ((nl = buffer.indexOf('\n')) !== -1) { handleGeminiLine(buffer.slice(0, nl)); buffer = buffer.slice(nl + 1); }
                }
                buffer += decoder.decode(); if (buffer) handleGeminiLine(buffer);
                if (!content && rawAll.trim().charAt(0) === '{') { /* relay/proxy may answer non-SSE JSON */
                    try { var __j = JSON.parse(rawAll); var __p = __j.candidates && __j.candidates[0] && __j.candidates[0].content && __j.candidates[0].content.parts;
                        if (__p) content = __p.map(function (p) { return p.text || ''; }).join(''); } catch (e) {} }
                if (content) return content;
                throw new Error('Gemini 500: Invalid response structure received from API.');
            } catch (err) {
                let msg = err.message || String(err);
                if (msg.indexOf('Gemini ') !== 0) msg = 'Gemini 500: ' + msg;
                throw new Error(msg);
            }
        }

        // Shared Memory Actions (persisted to localStorage, key idirector-memory-v1)
        // v2.37: memoryBoxBase is the storage value the box was loaded from or
        // last synced to ('' when storage was empty, never null after load);
        // memoryBoxDirty tracks unsaved edits. Writes run under the
        // 'idirector-memory' Web Lock when available; without locks, the
        // presence gate (__memoryGateClosed, workspace block) fails closed
        // when another window is open. A stale box never overwrites newer
        // storage: an unedited box refreshes; an edited box raises the
        // conflict panel and the edit is preserved until the Director
        // resolves it. Every successful write is verified by read-back.
        var memoryBoxBase = '';
        var memorySeedText = '';
        var memoryBoxDirty = false;
        var memoryBoxWired = false;
        function __withMemoryLock(fn) {
            if (navigator.locks && navigator.locks.request) return navigator.locks.request('idirector-memory', fn);
            return Promise.resolve().then(fn);
        }
        function __boxEl() { return document.getElementById('shared-memory-textarea'); }
        function loadSharedMemory() {
            var el = __boxEl();
            try {
                const stored = localStorage.getItem(MEMORY_LS_KEY);
                if (stored !== null && stored !== undefined) { if (el) el.value = stored; memoryBoxBase = stored; }
                else { memorySeedText = el ? el.value : ''; memoryBoxBase = ''; }
            } catch (e) { memorySeedText = el ? el.value : ''; memoryBoxBase = ''; }
            memoryBoxDirty = false;
            syncTeamNotesBox();
            if (el && !memoryBoxWired) {
                memoryBoxWired = true;
                el.addEventListener('input', function () {
                    memoryBoxDirty = (el.value !== memoryBoxBase);
                    var ind = document.getElementById('memory-unsaved-indicator');
                    if (ind) ind.style.display = memoryBoxDirty ? '' : 'none';
                });
            }
        }

        var teamNotesDirty = false;
        var teamNotesWired = false;
        function __teamNotesEl() { return document.getElementById('team-notes-textarea'); }
        function __teamNotesStatus(msg) { var st = document.getElementById('team-notes-status'); if (st) st.textContent = msg; }
        function syncTeamNotesBox() {
            var box = __teamNotesEl(); if (!box) return;
            if (!teamNotesWired) {
                teamNotesWired = true;
                box.addEventListener('input', function () {
                    teamNotesDirty = (box.value !== memoryBoxBase);
                    __teamNotesStatus(teamNotesDirty ? 'You have unsaved changes.' : 'Saved on this device.');
                });
            }
            if (teamNotesDirty) return;
            var stored = null;
            try { stored = localStorage.getItem(MEMORY_LS_KEY); } catch (e) {}
            if (stored !== null && stored !== undefined) {
                box.value = stored; memoryBoxBase = stored;
                var shared = __boxEl(); if (shared && !memoryBoxDirty) shared.value = stored;
                __teamNotesStatus('Saved on this device.');
            } else {
                var seed = __boxEl();
                box.value = seed ? seed.value : '';
                __teamNotesStatus('Not saved yet — tap Save notes to keep these notes on this device.');
            }
            teamNotesDirty = false;
        }
        async function saveTeamNotes() {
            var box = __teamNotesEl(); if (!box) return;
            var btn = document.getElementById('team-notes-save');
            var content = box.value;
            if (window.__memoryGateClosed && window.__memoryGateClosed()) {
                __teamNotesStatus('Your notes could not be saved in this browser. They are still shown here, but they may disappear if you refresh or close this page. Copy anything important before leaving.');
                return;
            }
            if (btn) btn.disabled = true;
            __teamNotesStatus('Saving…');
            try {
                await __withMemoryLock(async function () {
                    var storedNow;
                    try { storedNow = localStorage.getItem(MEMORY_LS_KEY); } catch (e) { storedNow = null; }
                    if (storedNow === null || storedNow === undefined) storedNow = '';
                    if (storedNow !== memoryBoxBase && content !== storedNow) {
                        throw new Error('notes changed in another window');
                    }
                    localStorage.setItem(MEMORY_LS_KEY, content);
                    if (localStorage.getItem(MEMORY_LS_KEY) !== content) throw new Error('read-back mismatch');
                });
            } catch (e) {
                teamNotesDirty = true;
                __teamNotesStatus(/another window/.test(e.message || '')
                    ? 'These notes changed in another window, so this edit was not saved over them. Your edit is still shown here — copy it, refresh, then paste and save again.'
                    : 'Your notes could not be saved in this browser. They are still shown here, but they may disappear if you refresh or close this page. Copy anything important before leaving.');
                if (btn) btn.disabled = false;
                return;
            }
            memoryBoxBase = content; memoryBoxDirty = false; teamNotesDirty = false;
            var shared = __boxEl(); if (shared) shared.value = content;
            var ind = document.getElementById('memory-unsaved-indicator'); if (ind) ind.style.display = 'none';
            __teamNotesStatus('Saved on this device.');
            try { logActivity('Team notes saved on this device (verified by read-back).', 'success'); } catch (e) {}
            if (btn) btn.disabled = false;
        }
        async function refreshDeviceSaveTruth() {
            var dev = document.getElementById('device-save-status');
            var help = document.getElementById('helper-save-status');
            if (!dev && !help) return;
            if (dev) dev.textContent = 'Checking whether teammate files are saving in this browser…';
            if (help) help.textContent = 'Checking the optional helper on this computer…';
            var health = null;
            try {
                if (window.AgentFS && AgentFS.health) health = await AgentFS.health();
                else if (window.AgentFS && AgentFS.localHealth) health = AgentFS.localHealth();
            } catch (e) { health = null; }
            if (dev) {
                if (health && health.ok) dev.textContent = 'Teammate files are saving in this browser, on this device — checked just now. They will not appear in another browser unless you export them.';
                else if (health && !health.ok) dev.textContent = 'This browser would not save teammate files (storage is full or blocked), so the latest change may not survive a refresh. Free up space or allow site storage, then check again.';
                else dev.textContent = 'Teammate-file saving in this browser has not been checked yet, so iDIRECTOR is not claiming it is saving.';
            }
            var helperStatus = 'unknown';
            try {
                if (window.AgentDaemon && AgentDaemon.probe) await AgentDaemon.probe();
                if (window.AgentDaemon && AgentDaemon.status) helperStatus = (AgentDaemon.status() || {}).status || 'unknown';
            } catch (e) { helperStatus = 'offline'; }
            if (help) {
                if (helperStatus === 'synced') help.textContent = 'The optional helper on this computer is connected and teammate files have synced to disk here.';
                else if (helperStatus === 'paired') help.textContent = 'The optional helper on this computer is connected. Sync has not been confirmed in this check.';
                else if (helperStatus === 'found-unpaired') help.textContent = 'A helper is running on this computer but is not connected yet, so teammate files are only in this browser for now.';
                else if (helperStatus === 'offline') help.textContent = 'No helper is connected on this device, so teammate files stay only in this browser. That is fine — everything here keeps working without it.';
                else help.textContent = 'The optional helper on this computer has not been checked yet, so iDIRECTOR is not claiming it is connected.';
            }
        }
        window.saveTeamNotes = saveTeamNotes;
        window.refreshDeviceSaveTruth = refreshDeviceSaveTruth;

        async function saveSharedMemory() {
            var el = __boxEl();
            if (!el) return;
            var content = el.value;
            if (window.__memoryGateClosed && window.__memoryGateClosed()) {
                logActivity('Shared memory NOT saved: another iDIRECTOR window is open and this browser cannot coordinate windows. Your edit is preserved in the box — close the other window or save from it.', 'error');
                alert('Another iDIRECTOR window is open and this browser cannot coordinate windows, so this save was refused. Your edit is still in the box — close the other window or save from it.');
                return;
            }
            await __withMemoryLock(async function () {
                var storedNow;
                try { storedNow = localStorage.getItem(MEMORY_LS_KEY); } catch (e) {
                    logActivity('Shared memory NOT saved: storage could not be read (' + (e.message || e) + '). Nothing was written.', 'error');
                    alert('Shared memory could not be read, so nothing was saved. Your edit is still in the box.');
                    return;
                }
                if (storedNow === null || storedNow === undefined) storedNow = '';
                if (storedNow !== memoryBoxBase) {
                    if (!memoryBoxDirty) {
                        el.value = storedNow; memoryBoxBase = storedNow; memoryBoxDirty = false;
                        logActivity('Shared memory changed in another window — this box was refreshed from storage; nothing was overwritten.', 'info');
                        alert('Shared memory changed in another window. This box has been refreshed from storage so nothing is lost.');
                        return;
                    }
                    showMemoryConflict(storedNow);
                    logActivity('Shared memory NOT saved: memory changed in another window while you were editing. Your edit is preserved — resolve the conflict in the Shared Memory view.', 'error');
                    return;
                }
                try {
                    localStorage.setItem(MEMORY_LS_KEY, content);
                    var readBack = localStorage.getItem(MEMORY_LS_KEY);
                    if (readBack !== content) throw new Error('read-back mismatch');
                } catch (e) {
                    logActivity('Shared memory NOT saved: the write could not be confirmed (' + (e.message || e) + '). Your edit is still in the box.', 'error');
                    alert('Shared memory was NOT saved — the write could not be confirmed. Your edit is still in the box.');
                    return;
                }
                memoryBoxBase = content; memoryBoxDirty = false;
                var ind = document.getElementById('memory-unsaved-indicator'); if (ind) ind.style.display = 'none';
                logActivity('Shared memory and direct guidelines saved (verified by read-back).', 'success');
                alert('Shared memory saved successfully!');
            });
        }

        function showMemoryConflict(storedText) {
            var panel = document.getElementById('memory-conflict-panel');
            var pre = document.getElementById('memory-conflict-stored');
            if (pre) pre.textContent = storedText || '(stored memory is empty)';
            if (panel) panel.style.display = '';
        }

        async function resolveMemoryConflict(choice) {
            var el = __boxEl();
            if (!el) return;
            var panel = document.getElementById('memory-conflict-panel');
            if (choice === 'keep') { if (panel) panel.style.display = 'none'; return; }
            if (window.__memoryGateClosed && window.__memoryGateClosed()) { alert('Another iDIRECTOR window is open and this browser cannot coordinate windows — resolve this from the other window or close it first.'); return; }
            await __withMemoryLock(async function () {
                var storedNow;
                try { storedNow = localStorage.getItem(MEMORY_LS_KEY); } catch (e) { storedNow = null; }
                if (storedNow === null || storedNow === undefined) storedNow = '';
                if (choice === 'discard') {
                    el.value = storedNow; memoryBoxBase = storedNow; memoryBoxDirty = false;
                    if (panel) panel.style.display = 'none';
                    logActivity('Memory conflict resolved: the box edit was discarded and the stored memory loaded.', 'info');
                    return;
                }
                var content = el.value;
                try {
                    localStorage.setItem(MEMORY_LS_KEY, content);
                    var readBack = localStorage.getItem(MEMORY_LS_KEY);
                    if (readBack !== content) throw new Error('read-back mismatch');
                } catch (e) {
                    logActivity('Memory conflict resolution FAILED: the write could not be confirmed (' + (e.message || e) + '). Your edit is still in the box.', 'error');
                    alert('That save could not be confirmed — your edit is still in the box and the conflict is still open.');
                    return;
                }
                memoryBoxBase = content; memoryBoxDirty = false;
                if (panel) panel.style.display = 'none';
                logActivity('Memory conflict resolved: stored memory replaced with the box edit, verified by read-back.', 'success');
            });
        }

        function sharedMemoryText(query) {
            var full = '';
            var storedMemory = null;
            try { storedMemory = localStorage.getItem(MEMORY_LS_KEY); } catch (e) {}
            if (storedMemory !== null && storedMemory !== undefined) full = storedMemory;
            else {
                const el = document.getElementById('shared-memory-textarea');
                full = el ? el.value : '';
            }
            if (query && full.length > 4000 && typeof window.LongMemoryPack === 'function') {
                try { return window.LongMemoryPack(query, 4000) || full; } catch (e) {}
            }
            return full;
        }

        // Dispatch Board Controller & Drag-Drop
        // Round 17: the Surface shows the same board — render into the main
        // columns and, when the Surface exists, into its columns too.
        function renderDispatchBoard() {
            renderDispatchColumns('');
            if (document.getElementById('surface-col-queued')) renderDispatchColumns('surface-');
            if (typeof window.updateHomeStrip === 'function') window.updateHomeStrip();
        }
        function renderDispatchColumns(prefix) {
            const cols = { queued: [], working: [], blocked: [], done: [] };
            (appState.tasks || []).forEach(t => { if (t && !t.archived && cols[t.status]) cols[t.status].push(t); });

            for (const status in cols) {
                const container = document.getElementById(prefix + `col-${status}`);
                if (!container) continue;
                container.innerHTML = cols[status].length ? '' : '<p class="text-[11px] text-slate-500">' +
                    ({ queued: 'Nothing waiting. Give the order above.', working: 'Nobody mid-task right now.',
                       blocked: 'Nothing blocked. Good.', done: 'Finished work lands here with its proof.' }[status] || 'Nothing here yet.') + '</p>';
                var countEl = document.getElementById(prefix + `count-${status}`);
                if (countEl) countEl.innerText = cols[status].length;

                cols[status].forEach(task => {
                    var __rev = (appState.reviews || []).find(function (r) { return r && ((r.taskId != null && r.taskId === task.id) || (r.title === task.title && r.author === task.assignee)); });
                    var __revChip = __rev ? '<p class="text-[10px] font-mono mb-2 ' + (__rev.status === 'rejected' ? 'text-red-300' : (__rev.status === 'approved' ? 'text-emerald-300' : 'text-amber-300')) + '">' + (status === 'done' ? 'Done dispatch · ' : '') + 'delivery ' + (__rev.status === 'rejected' ? 'DENIED' : String(__rev.status || 'pending').toUpperCase()) + '</p>' : '';
                    const card = document.createElement('div');
                    card.className = 'bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-xl p-3 shadow cursor-grab active:cursor-grabbing transition-all';
                    card.draggable = true;
                    card.ondragstart = (e) => e.dataTransfer.setData('text/plain', task.id);
                    card.innerHTML = `
                        <div class="flex items-center justify-between mb-2">
                            <span class="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-mono border border-indigo-500/30">${task.assignee}</span>
                            <span class="text-[10px] text-slate-500 font-mono">#${task.id}</span>
                        </div>
                        <p class="text-xs font-medium text-slate-200 mb-2">${esc((window.OrderControl && OrderControl.boardCardSummary) ? OrderControl.boardCardSummary(task) : (task.title || ''))}</p>
                        ${__revChip}
                        ${status === 'working' && task.progressLabel ? `<p class="text-[10px] font-mono text-sky-300 bg-sky-950/40 p-1.5 rounded border border-sky-900/50 mb-2">${esc(task.progressLabel)}</p>` : ''}
                        <p class="text-[11px] text-slate-400 mb-2">${esc((window.OrderControl && OrderControl.unifiedStatus) ? OrderControl.unifiedStatus({ building: status === 'working' || status === 'queued', checking: !!(__rev && __rev.status === 'pending' && status === 'done' && !__rev.devonDone), pendingReview: !!(__rev && (__rev.status === 'pending' || __rev.status === 'approved') && __rev.decidedBy !== 'Director'), userApproved: !!(__rev && __rev.status === 'approved' && __rev.decidedBy === 'Director'), rejected: !!(__rev && (__rev.status === 'rejected' || __rev.status === 'denied')), stopped: !!(task.cancelled || task.buyerStatus === 'Stopped') }) : (task.buyerStatus || status))}</p>
                    ${task.error ? `<p class="text-[10px] text-red-400 bg-red-950/40 p-1.5 rounded border border-red-900/50 mb-2">${esc(task.error)}</p>` : ''}
                        <div class="flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-slate-900">
                            <span>${esc(typeof plainBrainLabel === 'function' ? plainBrainLabel(task.model) : 'Team brain')}</span>
                            <button onclick="deleteTask(${task.id})" class="text-red-400 hover:text-red-300"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    `;
                    container.appendChild(card);
                });
            }
        }

        function allowDrop(e) { e.preventDefault(); }
        function dropTask(e, newStatus) {
            e.preventDefault();
            const taskId = parseInt(e.dataTransfer.getData('text/plain'));
            const task = appState.tasks.find(t => t.id === taskId);
            if (task) {
                task.status = newStatus;
                logActivity(`Task #${task.id} moved to ${newStatus}.`, 'info');
                renderDispatchBoard();
                if (newStatus === 'working') executeDispatch(task);
            }
        }

        function deleteTask(id) {
            appState.tasks = appState.tasks.filter(t => t.id !== id);
            logActivity(`Task #${id} deleted.`, 'info');
            renderDispatchBoard();
        }

        function runAutoDispatch() {
            logActivity('Auto-dispatch routine executed across agents.', 'success');
            alert('Auto-dispatch routine completed. Workloads balanced.');
        }

        // Team Builder Roster
        // Round 17: the Surface shows the same roster.
        function renderTeamRoster() {
            renderTeamRosterInto(document.getElementById('team-roster-grid'));
            var surfaceGrid = document.getElementById('surface-team-roster-grid');
            if (surfaceGrid) renderTeamRosterInto(surfaceGrid);
        }
        function renderTeamRosterInto(grid) {
            if (!grid) return;
            grid.innerHTML = '';
            chainOrderedTeammates().forEach(member => {
                const card = document.createElement('div');
                card.className = 'bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex items-center space-x-4';
                card.innerHTML = `
                    <div class="w-14 h-14 rounded-full bg-slate-950 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0 ${avatarMoodClass(member.name)}">
                        ${avatarFor(member)}
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between gap-2">
                            <h4 class="text-sm font-bold text-white truncate">${member.name}</h4>
                            <span class="model-pill shrink-0 whitespace-nowrap text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/30">${(typeof engineLabelFor === 'function' ? engineLabelFor(member) : member.model)}</span>
                        </div>
                        <p class="text-xs text-slate-400 mb-1">${member.role}</p>
                        ${skillsChips(member)}
                        <div class="mb-2"></div>
                        <div class="flex items-center space-x-2">
                            <button onclick="openDevice('${member.name}')" class="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 px-3 py-1 rounded text-xs font-medium transition-all">Open Device</button>
                            <button onclick="regenerateAvatar('${member.name}')" class="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-3 py-1 rounded text-xs font-medium transition-all">New face</button>
                        </div>
                    </div>
                `;
                grid.appendChild(card);
            });
        }

        // Reviews Controller (with blank-ruling rejection support)
        function renderReviews() {
            renderReviewsInto(document.getElementById('reviews-list'), '');
            var surfaceList = document.getElementById('surface-reviews-list');
            if (surfaceList) renderReviewsInto(surfaceList, 'surface-');
            var surfaceBadge = document.getElementById('surface-review-badge');
            if (surfaceBadge) surfaceBadge.innerText = appState.reviews.filter(r => (r.status || 'pending') === 'pending').length;
            if (typeof window.renderDeliveryControls === 'function') window.renderDeliveryControls();
        }
        // Display-only honesty for verdicts ruled under older grading
        // law: never rewrite a historical ruling, but say plainly when
        // today's exact-reply rule would rule the same delivery the
        // other way (exact short reply denied under the old 40-char
        // floor; verbose non-exact prose approved before the contract).
        function __historicalRegradeNote(rev) {
            try {
                if (!rev || !rev.status || rev.status === 'pending' || rev.bundle || !rev.content) return '';
                var task = (appState.tasks || []).find(function (t) { return t && ((rev.taskId != null && t.id === rev.taskId) || (t.title === rev.title && t.assignee === rev.author)); });
                if (!task) return '';
                var v = __exactReplyVerdict(task, String(rev.content || '').trim());
                if (!v.contract) return '';
                if (v.exact && rev.status === 'rejected') return 'Historical verdict unchanged. Under today\'s exact-reply rule this delivery would pass — it matches the exact contract in the order.';
                if (!v.exact && rev.status === 'approved') return 'Historical verdict unchanged. Under today\'s exact-reply rule this delivery would not pass — it does not match the exact contract in the order.';
            } catch (e) {}
            return '';
        }
        window.__historicalRegradeNote = __historicalRegradeNote;
        function renderReviewsInto(list, idPrefix) {
            if (!list) return;
            list.innerHTML = '';
            var __pendingCt = appState.reviews.filter(r => (r.status || 'pending') === 'pending').length;
            var __blockedCt = (appState.tasks || []).filter(t => t && !t.archived && t.status === 'blocked').length;
            if (!idPrefix) { var __rb = document.getElementById('review-badge'); if (__rb) __rb.innerText = __pendingCt; if (window.__decisionCounts) { var __dcx = window.__decisionCounts(); var __db = document.getElementById('decisions-badge'); if (__db) __db.innerText = __dcx.total; var __hb = document.getElementById('home-pending-count'); if (__hb) __hb.innerText = __dcx.total; } }
            var __sum = document.createElement('div');
            __sum.className = 'text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2';
            __sum.innerHTML = appState.reviews.length + ' deliveries · ' + __pendingCt + ' pending · ' + appState.reviews.filter(r => r.status === 'approved').length + ' approved · ' + appState.reviews.filter(r => r.status === 'rejected').length + ' denied. Board Done counts finished dispatches, including denied ones — it is not an approval count. Blocked dispatches (' + __blockedCt + ') wait in Decisions.';
            list.appendChild(__sum);
            if (!appState.reviews.length) {
                var __empty = document.createElement('p');
                __empty.className = 'text-xs text-slate-500';
                __empty.textContent = 'No deliveries yet. When the team finishes a build, it lands here for your approval — with its checks score and download.';
                list.appendChild(__empty);
            }

            appState.reviews.forEach(rev => {
                const item = document.createElement('div');
                item.className = 'bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl';
                var approveOnclick = idPrefix ? 'approveReview(' + rev.id + ', document.getElementById(\'' + idPrefix + 'feedback-' + rev.id + '\'))' : 'approveReview(' + rev.id + ')';
                var rejectOnclick = idPrefix ? 'rejectReview(' + rev.id + ', document.getElementById(\'' + idPrefix + 'feedback-' + rev.id + '\'))' : 'rejectReview(' + rev.id + ')';
                var __verdictLine = (typeof window.pendingReviewLine === 'function') ? window.pendingReviewLine(rev) : '';
                var __hasErr = __verdictLine.indexOf('HAS ERRORS') !== -1 || rev.verified === false;
                var __score = reviewScore(rev);
                var __files = (rev.bundle && Array.isArray(rev.bundle.files)) ? rev.bundle.files : [];
                var __fileBytes = __files.reduce(function (n, bf) { return n + (Number(bf.bytes) || 0); }, 0);
                var __isBundle = !!rev.bundle || rev.deliveryKind === 'bundle';
                var __demoDl = (typeof window.licenseIsActive === 'function') && !window.licenseIsActive();
                var __zipName = String((rev.bundle && rev.bundle.project) || rev.title || 'delivery').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) + '.zip';
                var __dlLabel = __demoDl ? 'Download (.txt demo)' : (__isBundle ? 'Download ZIP' : 'Download');
                var __status = rev.status || 'pending';
                var __histNote = __historicalRegradeNote(rev);
                var __opFeedback = (rev.operatorRuling && rev.operatorRuling.feedback) || '';
                var __feedbackHtml = '';
                if (__opFeedback) __feedbackHtml += '<p class="text-xs text-slate-200 mb-4 bg-slate-950/60 p-3 rounded-lg border border-slate-800"><span class="font-bold">Operator ruling:</span> ' + esc(__opFeedback) + '</p>';
                if (rev.directorFeedback) __feedbackHtml += '<p class="text-xs text-emerald-300 mb-4 bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/30"><span class="font-bold">Director\'s feedback:</span> ' + esc(rev.directorFeedback) + '</p>';
                else if (rev.feedback && rev.feedback !== __opFeedback) __feedbackHtml += '<p class="text-xs text-emerald-300 mb-4 bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/30"><span class="font-bold">' + (/by Operator|Operator watchdog|Operator \(buyer-clean/.test(rev.feedback) ? 'Operator ruling:' : 'Director\'s feedback:') + '</span> ' + esc(rev.feedback) + '</p>';
                var __gateOk = !!(rev.content && __isBundle && releaseGateOk(rev, 'preview'));
                var __dlOk = !!(rev.content && __isBundle && releaseGateOk(rev, 'download'));
                var __gateReason = __isBundle ? bundleGateReason(rev) : '';
                var __numOr = function (v, suffix) { return (v == null || !isFinite(v)) ? 'not recorded' : (v + suffix); };
                item.innerHTML = `
                    <div class="flex items-center justify-between mb-2 flex-wrap gap-1">
                        <span class="text-xs font-bold text-indigo-300">${esc(rev.author || 'Unknown seat')}</span>
                        <span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded uppercase font-mono">${esc(__status)}</span>
                        ${rev.archived ? '<span class="text-[10px] bg-slate-500/20 text-slate-300 px-2 py-0.5 rounded uppercase font-mono">Archived history</span>' : ''}
                        ${__hasErr ? '<span class="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded uppercase font-mono">Has errors</span>' : (rev.verified === true && __status !== 'pending' ? '<span class="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded uppercase font-mono">Ran clean</span>' : '')}
                    </div>
                    <h3 class="text-sm font-bold text-white mb-1">${esc(rev.title || 'Untitled delivery')}</h3>
                    ${__verdictLine ? `<p class="text-[11px] ${__hasErr ? 'text-red-300' : 'text-slate-300'} mb-2">${esc(__verdictLine)}</p>` : ''}
                    ${__histNote ? `<p class="text-[11px] text-amber-300 mb-2 bg-amber-500/10 p-2 rounded-lg border border-amber-500/30">${esc(__histNote)}</p>` : ''}
                    <div class="flex items-center flex-wrap gap-2 mb-3" data-delivery-evidence="${rev.id}">
                        <span class="text-xs font-bold ${__score ? (__score.passed === __score.total && !__hasErr && rev.status !== 'rejected' ? 'text-emerald-300' : 'text-amber-300') : 'text-slate-400'} bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-1.5">${__score ? 'Checks score: ' + __score.passed + '/' + __score.total + ' · ' + __score.pct + '%' + (__score.storedOnly ? ' · stored score, checks not recorded' : '') + (rev.status === 'rejected' ? ' · denied — see verdict' : '') : 'Checks score: not graded yet'}</span>
                        ${__files.length ? `<span class="text-[11px] font-mono text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-1.5">${__files.length} file${__files.length === 1 ? '' : 's'} · ${__fileBytes} bytes${__isBundle && !__demoDl ? ' · ' + esc(__zipName) : ''}</span>` : ''}
                        ${__dlOk ? `<button onclick="downloadDelivery(${rev.id})" class="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">${__dlLabel}</button>` : ''}
                    </div>
                    ${rev.providerReceipt ? `<p class="text-[10px] font-mono text-slate-400 mb-2">Brain receipt: ${esc(typeof plainBrainLabel === 'function' ? plainBrainLabel(rev.providerReceipt.model) : 'Team brain')}${rev.providerReceipt.fallback ? ' · backup answered' : ' · first brain answered'} · ${__numOr(rev.providerReceipt.latencyMs, 'ms')} · ${__numOr(rev.providerReceipt.responseChars, ' chars')} · ${esc(rev.providerReceipt.at || 'time not recorded')}</p>` : ''}
                    <p class="text-xs text-slate-300 mb-4 bg-slate-950/60 p-3 rounded-lg border border-slate-800">${esc(rev.summary || 'No summary recorded.')}</p>
                    ${rev.bundle ? `<div class="mb-4 text-[11px] font-mono text-slate-300 bg-slate-950/60 p-3 rounded-lg border border-indigo-800"><div class="font-bold text-indigo-300 mb-1">Bundle manifest — ${esc(rev.bundle.project || 'not recorded')} · ${esc(rev.bundle.language || 'not recorded')} · entry: ${esc(rev.bundle.entry || 'not recorded')}${rev.bundle.libraries && rev.bundle.libraries.length ? ' · libraries: ' + esc(rev.bundle.libraries.join(', ')) : ''}</div>${rev.bundle.assembled ? '<div class="text-indigo-200 mb-1">Assembled mechanically by the app — pinned libraries inserted and manifest computed by the app, not written by the seat.</div>' : ''}${(rev.bundle.files || []).map(function (bf) { return '<div>' + esc(bf.path || 'not recorded') + ' — ' + (Number(bf.bytes) || 0) + ' bytes — sha256 ' + esc(bf.sha256 || 'not recorded') + '</div>'; }).join('')}<div class="mt-1 text-indigo-200">Bundle digest: ${esc(rev.bundle.digest || 'not recorded')}</div></div>` : ''}
                    ${rev.runEvidence ? `<div class="mb-4 text-[11px] font-mono text-slate-300 bg-slate-950/60 p-3 rounded-lg border border-slate-800"><span class="font-bold text-slate-100">Run evidence</span> — loaded: ${rev.runEvidence.loadFired ? 'yes' : 'no'} · runtime errors: ${(rev.runEvidence.runtimeErrors || []).length}${(rev.runEvidence.canvases || []).map(function (cv) { var __dim = (cv.w == null || cv.h == null) ? 'size not recorded' : cv.w + '×' + cv.h; return cv.tainted ? ' · canvas: ' + __dim + ', could not be sampled' : ' · canvas: ' + __dim + ', ' + __numOr(cv.drawnPct, '% drawn') + ', ' + __numOr(cv.colors, ' colors') + ', σ ' + __numOr(cv.lumStd, '') + ', ' + __numOr(cv.regions, '/9 regions'); }).join('')} · DOM: ${__numOr(rev.runEvidence.domChildren, ' elements')}, ${__numOr(rev.runEvidence.visibleTextChars, ' visible chars')}</div>` : ''}
                    ${(rev.checkErrors && rev.checkErrors.length && rev.verified === false) ? `<p class="text-xs text-red-300 mb-4 bg-red-500/10 p-3 rounded-lg border border-red-500/30"><span class="font-bold">Grading:</span><br>${rev.checkErrors.map(function (ce) { return esc(ce); }).join('<br>')}</p>` : ''}
                    ${rev.shapeError && __isBundle ? `<p class="text-xs text-red-300 mb-4 bg-red-500/10 p-3 rounded-lg border border-red-500/30"><span class="font-bold">Refused at intake:</span> ${esc(rev.shapeError)}</p>` : ''}
                    ${__feedbackHtml}
                    ${rev.content && __isBundle ? `<div class="mb-4">${__gateOk ? `<details><summary class="text-[11px] text-slate-400 cursor-pointer select-none">Raw delivery (collapsed — verdict and evidence above decide)</summary><pre class="delivery-raw text-[11px] text-slate-400 bg-slate-950/60 p-3 rounded-lg border border-slate-800 overflow-auto max-h-96 whitespace-pre-wrap font-mono mt-2">${esc(rev.content)}</pre></details><div class="flex flex-wrap gap-2 mt-2"><button onclick="openDelivery(${rev.id})" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium">Open</button>${__dlOk ? `<button onclick="downloadDelivery(${rev.id})" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium">${__dlLabel}</button>` : `<button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-medium opacity-60 cursor-not-allowed">${__dlLabel}</button>`}<button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-medium opacity-60 cursor-not-allowed">Download APK</button></div><p class="text-[11px] text-slate-400 mt-2">Download ZIP is your delivery today. APK (installable Android app) is not available yet — it needs the Android build service, and this build's ZIP is the exact reviewed source it will be built from.</p>` : `<div class="flex flex-wrap gap-2 mt-2"><button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-medium opacity-60 cursor-not-allowed">Open</button><button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-medium opacity-60 cursor-not-allowed">Download ZIP</button><button disabled aria-disabled="true" class="bg-slate-800 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-medium opacity-60 cursor-not-allowed">Download APK</button></div><p class="text-[11px] text-amber-300 mt-2">${esc(__gateReason)}</p><p class="text-[11px] text-slate-400 mt-1">APK is in progress — the Android build service is not proven yet, so there is no installable Android app to download today.</p>`}</div>` : (rev.content && rev.status !== 'rejected' ? `<div class="mb-4"><details><summary class="text-[11px] text-slate-400 cursor-pointer select-none">Raw delivery (collapsed — verdict and evidence above decide)</summary><pre class="delivery-raw text-[11px] text-slate-400 bg-slate-950/60 p-3 rounded-lg border border-slate-800 overflow-auto max-h-96 whitespace-pre-wrap font-mono mt-2">${esc(rev.content)}</pre></details></div>` : '')}
                    ${__status === 'pending' ? `<div class="space-y-3">
                        <div>
                            <label class="block text-[11px] font-medium text-slate-400 mb-1">Feedback / Rejection Reason (Required for rejection)</label>
                            <input type="text" id="${idPrefix}feedback-${rev.id}" value="" placeholder="Provide structured feedback..." class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500">
                        </div>
                        <div class="flex items-center space-x-3">
                            <button onclick="${approveOnclick}" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Approve</button>
                            <button onclick="${rejectOnclick}" class="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all">Reject (Blank-Ruling Guard)</button>
                        </div>
                    </div>` : '<p class="text-[11px] text-slate-400">Already decided — Approve/Reject are closed for this card. The historical verdict above stands as ruled at the time.</p>'}
                `;
                list.appendChild(item);
            });
        }

        // Round 17: an optional second argument lets the Surface copy pass
        // its own feedback input (surface-feedback-<id>); otherwise the main
        // input is used, exactly as before.
        async function approveReview(id, feedbackInput) {
            const rev = appState.reviews.find(r => r.id === id);
            if (rev && rev.bundle && (rev.verified !== true || rev.shapeError || (Array.isArray(rev.checkErrors) && rev.checkErrors.length) || ((/\.html?$/i.test((rev.bundle && rev.bundle.entry) || '') && (!rev.visualGate || rev.visualGate.verdict !== 'PASS')) || (rev.visualGate && rev.visualGate.verdict !== 'PASS')))) { alert('Approve stopped: this bundle failed its checks/gate, so it cannot be approved, opened, or downloaded. Redeliver a passing bundle.'); return; }
            if (rev && rev.bundle && !bundleGateOk(rev, { forApproval: true })) { alert('Approve stopped: this exact build has not passed its checks and visual gate, so it cannot be approved for download. Open it in the Testing Room, test it at 390px and 320px, record the visual check there, then approve. If it failed its checks, redeliver a passing build.'); return; }
            if (!feedbackInput) feedbackInput = document.getElementById(`feedback-${id}`);
            const feedbackText = feedbackInput ? feedbackInput.value.trim() : '';
            if (rev && rev.bundle) {
                /* Release law: approval is the previewed ->
                   director-approved transition, binding root +
                   manifest + the exact ZIP hash precomputed from the
                   frozen files. Previewed requires real Testing Room
                   390+320 mounts (Quinn P1): a recorded Devon PASS alone
                   stays checked, so Decisions approve refuses plainly
                   until the Director previews the exact build in the
                   room and approves there. */
                const rel = ensureRelease(rev);
                if (rel && RELEASE_RANK[rel.state] >= RELEASE_RANK['director-approved'] && releaseGateOk(rev, 'download')) return;
                if (!rel || rel.state !== 'previewed') {
                    alert('Approve stopped: open the Testing Room first, preview this exact build at 390px and 320px, record the visual check, then approve that exact version. ' + bundleGateReason(rev));
                    return;
                }
                try {
                    const asm = await __assembleFrozenOracle(rev);
                    if (!__relOracleMatches(asm, rel)) throw new Error('assembled files do not hash-equal the frozen reviewed version, so nothing was approved. Ask the team to redeliver.');
                    const blob = buildBundleZip(asm);
                    const zipBytes = new Uint8Array(await blob.arrayBuffer());
                    const zipSha256 = __sha256BytesHexSync(zipBytes);
                    const ruled = transitionRelease(rev, 'approve', { approvedBy: 'Director',
                        root: rel.root, manifestSha256: rel.manifestSha256,
                        zipSha256: zipSha256, note: feedbackText || null });
                    if (!ruled.ok) { alert('Approve stopped: ' + ruled.reason); return; }
                } catch (e) {
                    alert('Approve stopped: ' + (e && e.message ? e.message : e));
                    return;
                }
                if (feedbackText) { rev.directorFeedback = feedbackText; rev.feedback = feedbackText; }
                logActivity(`Review #${id} approved.` + (feedbackText ? ` Feedback: "${feedbackText}"` : ''), 'success');
                if (window.logFeed) logFeed('decision', 'Director', 'Approved: "' + rev.title + '"' + (feedbackText ? ' — ' + feedbackText : ''), null, rev.id);
                renderReviews();
                if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
                if (typeof renderDecisions === 'function') renderDecisions();
                return;
            }
            if (rev && ((rev.status || 'pending') === 'pending' || (rev.status === 'approved' && !artifactApprovalOk(rev)))) {
                if (feedbackText) { rev.directorFeedback = feedbackText; rev.feedback = feedbackText; }
                rev.status = 'approved';
                rev.decidedAt = new Date().toISOString();
                rev.decidedBy = 'Director';
                logActivity(`Review #${id} approved.` + (feedbackText ? ` Feedback: "${feedbackText}"` : ''), 'success');
                if (window.logFeed) logFeed('decision', 'Director', 'Approved: "' + rev.title + '"' + (feedbackText ? ' — ' + feedbackText : ''), null, rev.id);
                renderReviews();
            }
        }

        function rejectReview(id, feedbackInput) {
            if (!feedbackInput) feedbackInput = document.getElementById(`feedback-${id}`);
            if (!feedbackInput) { alert('Blank-Ruling Rejection Guard: Please provide structured feedback before rejecting.'); return; }
            const feedbackText = feedbackInput.value.trim();
            if (!feedbackText) {
                alert('Blank-Ruling Rejection Guard: Please provide structured feedback before rejecting.');
                feedbackInput.focus();
                return;
            }
            const rev = appState.reviews.find(r => r.id === id);
            if (rev && rev.bundle) {
                /* Release law: Director denial is the deny transition;
                   denied is absorbing for this exact version. */
                const rel = ensureRelease(rev);
                if (rel && rel.state === 'denied') return;
                if (rel && RELEASE_RANK[rel.state] >= RELEASE_RANK['zip-delivered']) {
                    alert('Deny stopped: this exact version was already delivered as a ZIP. A changed build supersedes it through the full chain.');
                    return;
                }
                const ruled = rel ? transitionRelease(rev, 'deny', { by: 'Director', reason: feedbackText }) : { ok: false };
                if (!ruled.ok) {
                    rev.status = 'rejected'; rev.directorApproval = null;
                    rev.directorDenial = { root: (rev.bundle && rev.bundle.digest) || '', contentSha256: sha256HexSync(rev.content || ''), deniedAt: new Date().toISOString(), deniedBy: 'Director' };
                }
                rev.directorFeedback = feedbackText;
                rev.feedback = feedbackText;
                rev.decidedAt = new Date().toISOString();
                rev.decidedBy = 'Director';
                logActivity(`Review #${id} rejected with feedback: "${feedbackText}"`, 'error');
                if (window.logFeed) logFeed('decision', 'Director', 'Denied: "' + rev.title + '" — ' + feedbackText, null, rev.id);
                renderReviews();
                if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
                return;
            }
            if (rev && (rev.status || 'pending') === 'pending') {
                rev.status = 'rejected';
                rev.directorApproval = null;
                rev.directorDenial = { root: (rev.bundle && rev.bundle.digest) || '', contentSha256: sha256HexSync(rev.content || ''), deniedAt: new Date().toISOString(), deniedBy: 'Director' };
                rev.directorFeedback = feedbackText;
                rev.feedback = feedbackText;
                rev.decidedAt = new Date().toISOString();
                rev.decidedBy = 'Director';
                logActivity(`Review #${id} rejected with feedback: "${feedbackText}"`, 'error');
                if (window.logFeed) logFeed('decision', 'Director', 'Denied: "' + rev.title + '" — ' + feedbackText, null, rev.id);
                renderReviews();
            }
        }

        // Recurring Work Controller
        function renderRecurring() {
            const list = document.getElementById('recurring-list');
            list.innerHTML = appState.recurring.length ? '' : '<p class="text-xs text-slate-500">No recurring work yet. Add one and it will show here.</p>';
            appState.recurring.forEach(rec => {
                const item = document.createElement('div');
                item.className = 'bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between shadow-lg';
                item.innerHTML = `
                    <div>
                        <h4 class="text-xs font-bold text-white mb-1">${rec.title}</h4>
                        <p class="text-[11px] text-slate-400 font-mono"><i class="fa-solid fa-clock mr-1 text-indigo-400"></i>${rec.schedule}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">${rec.status}</span>
                `;
                list.appendChild(item);
            });
        }

        // Channels Controller
        function renderChannels() {
            const list = document.getElementById('channel-list');
            list.innerHTML = '';
            appState.channels.forEach(ch => {
                const btn = document.createElement('button');
                btn.className = `w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-all flex items-center space-x-2 ${appState.currentChannel === ch.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`;
                btn.innerHTML = `<i class="fa-solid fa-hashtag text-[10px]"></i><span>${ch.name}</span>`;
                btn.onclick = () => {
                    appState.currentChannel = ch.id;
                    renderChannels();
                    renderChannelMessages();
                };
                list.appendChild(btn);
            });
            renderChannelMessages();
        }

        function renderChannelMessages() {
            const ch = appState.channels.find(c => c.id === appState.currentChannel);
            if (!ch) return;
            document.getElementById('current-channel-name').innerText = ch.name;
            document.getElementById('current-channel-desc').innerText = ch.desc;

            const container = document.getElementById('channel-messages');
            container.innerHTML = ch.messages.length ? '' : '<p class="text-xs text-slate-500">No messages yet in this channel.</p>';
            ch.messages.forEach(msg => {
                const div = document.createElement('div');
                div.className = 'bg-slate-900/60 border border-slate-800/80 rounded-xl p-3 shadow';
                div.innerHTML = `
                    <div class="flex items-center justify-between mb-1">
                        <span class="text-xs font-bold text-indigo-300">${msg.sender}</span>
                        <span class="text-[10px] text-slate-500 font-mono">${msg.time}</span>
                    </div>
                    <p class="text-xs text-slate-200">${msg.text}</p>
                `;
                container.appendChild(div);
            });
            container.scrollTop = container.scrollHeight;
        }

        function sendChannelMessage() {
            const input = document.getElementById('channel-input');
            const text = input.value.trim();
            if (!text) return;
            const ch = appState.channels.find(c => c.id === appState.currentChannel);
            if (ch) {
                ch.messages.push({ sender: 'Finn', text: text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
                input.value = '';
                renderChannelMessages();
                logActivity(`Message sent in ${ch.name}`, 'info');
            }
        }

        // Activity Log Controller
        function renderActivityLog() {
            const list = document.getElementById('activity-log-list');
            list.innerHTML = appState.activity.length ? '' : '<p class="text-xs text-slate-500">No activity yet. Orders and results will show here.</p>';
            appState.activity.forEach(act => {
                const item = document.createElement('div');
                item.className = 'bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center space-x-3 shadow';
                let color = 'text-indigo-400';
                if (act.type === 'success') color = 'text-emerald-400';
                if (act.type === 'error') color = 'text-red-400';
                item.innerHTML = `
                    <span class="text-[11px] text-slate-500 font-mono">${act.time}</span>
                    <span class="text-xs ${color} flex-1">${act.text}</span>
                `;
                list.appendChild(item);
            });
        }

        function logActivity(text, type = 'info') {
            appState.activity.unshift({
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                text: text,
                type: type
            });
        }

        // Dispatch Execution Engine (real Gemini work)
        function dispatchTypeFor(title) {
            if (/build|code|game|app|website|chess|feature/i.test(title)) return 'build';
            if (/research|report|competitor|list|audit|analy/i.test(title)) return 'research';
            return 'general';
        }

        // Strip a markdown code fence wrapped around a whole delivery
        // (the model keeps returning ```html ... ``` around files).
        function stripCodeFences(text) {
            let t = String(text || '').trim();
            t = t.replace(/^```(?:html|htm|javascript|js|css)?[ \t]*\r?\n?/i, '');
            t = t.replace(/\r?\n?```[ \t]*$/i, '');
            return t.trim();
        }

        async function executeDispatch(task) {
            /* L24 deep fix: no alternate single-call path. Every dispatch
               runs the brief executor (skeleton-first chunkedBuild for
               policy builds); this legacy body is unreachable when the
               wrapper script loaded. */
            if (window.executeDispatchWithBrief && window.executeDispatchWithBrief !== executeDispatch) return window.executeDispatchWithBrief(task);
            if (!task || task._running) return;
            task._running = true;
            task.status = 'working';
            task.error = null;
            renderDispatchBoard();
            const mate = appState.teammates.find(m => m.name === task.assignee) || { name: task.assignee, role: '', model: appState.defaultModel };
            logActivity(`Started working on dispatch: "${task.title}"`, 'info');
            try {
                const brain = getBrainConfig();
                const active = activeBrainKey();
                if (!active.key) throw new Error(brainDisplayName(active.provider) + ' 401: API key needed in Brain tab.');
                const type = isBuildLikeDelivery('', task) ? 'build' : dispatchTypeFor(task.title);
                let prompt = 'Shared Memory & Directives:\n' + sharedMemoryText(task.title + '\n' + (task.brief || '') + '\n' + (task.skill || '')) + '\n\nAssignee: ' + mate.name + ' (' + (mate.role || '') + ', engine ' + ((typeof engineLabelFor === 'function') ? engineLabelFor(mate) : (mate.model || '')) + ')\nTask Title: ' + task.title + '\n\n';
                if (type === 'build') {
                    prompt += buildPromptForOrder((task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                } else if (type === 'research') {
                    prompt += 'Return a full written report detailing findings and recommendations. Write in plain, friendly English.';
                } else {
                    prompt += 'Complete this task thoroughly and professionally in plain, friendly English.';
                }
                const resultText = await brainGenerate(prompt);
                if (window.__cancelledGuard && window.__cancelledGuard(task)) { task.status = 'blocked'; renderDispatchBoard(); return; }
                const cleanText = stripCodeFences(resultText);
                task.status = 'done';
                task.error = null;
                const plain = cleanText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                let asm = null;
                let verified = { ok: true, errors: [] };
                if (type === 'build') { asm = await assembleDelivery(cleanText); verified = await verifyDelivery(cleanText, asm); }
                const bundleRec = (asm && asm.ok) ? asm.record : null;
                const shapeErr = (asm && asm.shapeError) ? asm.shapeError : null;
                if (shapeErr) logActivity('Refused at intake: "' + task.title + '" arrived as a single file with no bundle envelope. ' + shapeErr, 'error');
                var __rev1 = {
                    id: Date.now(),
                    taskId: task.id,
                    title: task.title,
                    author: task.assignee,
                    summary: plain.slice(0, 180) || 'Delivery ready for review.',
                    content: cleanText,
                    status: 'pending',
                    feedback: '',
                    bundle: bundleRec,
                    shapeError: shapeErr,
                    deliveryKind: (type === 'build') ? 'bundle' : 'prose',
                    verified: (type === 'build') ? verified.ok : undefined,
                    checkErrors: (type === 'build') ? verified.errors : undefined,
                    runEvidence: verified.evidence || null,
                    contribution: __contributionFor(task, cleanText),
                    providerReceipt: window.__lastBrainReceipt || null
                };
                appState.reviews.unshift(__rev1);
                operatorAutoRuleReview(__rev1, task);
                logActivity(`Completed dispatch: "${task.title}". Moved to Reviews.`, 'success');
            } catch (err) {
                task.status = 'blocked';
                task.error = 'Could not be done: ' + (err.message || String(err));
                logActivity(`Failed dispatch "${task.title}": ${task.error}`, 'error');
            }
            task._running = false;
            renderDispatchBoard();
            renderReviews();
        }

        // Open (v2.42): a bundle review is re-assembled on demand (pinned
        // assets re-fetched and re-verified) and shown in a new tab inside
        // a sandboxed iframe (allow-scripts only, opaque origin), so
        // delivery code cannot reach iDIRECTOR's localStorage or keys.
        // Assembly failure is loud; an incomplete bundle is never opened
        // as if complete. Non-bundle deliveries keep the prior behavior.
        // In-page preview dialog: Open must always show something —
        // a tab, this dialog, or a plain verdict. Never silence.
        function showDeliveryPreview(title, html) {
            var old = document.getElementById('delivery-preview-dialog');
            if (old) old.remove();
            var wrap = document.createElement('div');
            wrap.id = 'delivery-preview-dialog';
            wrap.setAttribute('role', 'dialog');
            wrap.setAttribute('aria-label', 'Preview: ' + title);
            wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.88);display:flex;flex-direction:column;padding:16px;';
            var bar = document.createElement('div');
            bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;';
            var label = document.createElement('strong');
            label.style.cssText = 'color:#fff;font-size:14px;';
            label.textContent = 'Preview — ' + title;
            var close = document.createElement('button');
            close.textContent = 'Close preview';
            close.style.cssText = 'background:#4f46e5;color:#fff;border:0;border-radius:10px;padding:8px 14px;font-weight:600;cursor:pointer;';
            close.onclick = function () { wrap.remove(); };
            bar.appendChild(label); bar.appendChild(close);
            var frame = document.createElement('iframe');
            frame.setAttribute('sandbox', 'allow-scripts');
            frame.title = 'Your build, preview';
            frame.style.cssText = 'flex:1;width:100%;border:0;border-radius:14px;background:#fff;';
            frame.srcdoc = html;
            wrap.appendChild(bar); wrap.appendChild(frame);
            document.body.appendChild(wrap);
            close.focus();
        }
        window.showDeliveryPreview = showDeliveryPreview;
        async function openDelivery(id) {
            const rev = appState.reviews.find(r => r.id === id);
            /* Release law: Open at previewed or beyond; denied/
               superseded bytes never open. Prose keeps the old gate. */
            const __openOk = rev && rev.bundle ? releaseGateOk(rev, 'preview') : bundleGateOk(rev);
            if (!__openOk) { alert('Open stopped: ' + (rev && rev.bundle ? bundleGateReason(rev) : 'only an approved verified bundle can be opened. Prose, rejected, denied, or pending-unverified work is not buyer proof.')); return; }
            if (!rev || !String(rev.content || '').trim()) {
                alert('Open stopped: this delivery has no content to open yet. Nothing was lost — download is still available when the team delivers files.');
                return;
            }
            if (!parseBundle(rev.content) && /<<<BUNDLE|<<<FILE/.test(rev.content)) {
                alert('Open failed: this bundle is malformed (its envelope does not parse), so it was not previewed as if complete. Nothing was lost.');
                return;
            }
            if (!parseBundle(rev.content)) {
                // Prose delivery: always the in-page preview dialog.
                // window.open(blob) showed nothing live Dec 17.
                var __pre = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(rev.title || 'Delivery') + '</title></head>'
                    + '<body style="font-family:system-ui;background:#0b1d3a;color:#f2f6ff;padding:24px">'
                    + '<h1 style="font-size:18px">' + esc(rev.title || 'Delivery') + '</h1>'
                    + '<pre style="white-space:pre-wrap;font:14px/1.6 system-ui">' + esc(rev.content) + '</pre></body></html>';
                showDeliveryPreview(rev.title || 'your build', __pre);
                return;
            }
            const win = window.open('', '_blank');
            if (win) {
                try {
                    win.document.open();
                    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Opening your build — iDIRECTOR</title></head><body style="font-family:system-ui;background:#0b1020;color:#fff;padding:32px"><h1>Opening your build…</h1><p>Assembling and verifying every file. This tab becomes your preview; if assembly stops, the reason appears here.</p></body></html>');
                    win.document.close();
                } catch (_) {}
            }
            try {
                const asm = await assembleDelivery(rev.content);
                if (!asm.ok) throw new Error(asm.errors.join('; '));
                if (!assembledMatchesRecord(asm, rev)) throw new Error('assembled files do not match the reviewed bundle, so nothing was opened. Ask the team to redeliver.');
                if (rev.release && asm.record.digest !== rev.release.root) throw new Error('assembled files do not hash-equal the frozen reviewed version, so nothing was opened. Ask the team to redeliver.');
                const html = buildSandboxEntryHtml(asm);
                if (!win) { showDeliveryPreview(asm.project || rev.title || 'your build', html); return; }
                win.document.open();
                win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(asm.project) + ' — assembled by iDIRECTOR</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style></head><body></body></html>');
                win.document.close();
                const frame = win.document.createElement('iframe');
                frame.setAttribute('sandbox', 'allow-scripts');
                frame.srcdoc = html;
                win.document.body.appendChild(frame);
            } catch (e) {
                const msg = 'Open failed: ' + (e && e.message ? e.message : e) + ' Nothing was lost — Download ZIP is still available.';
                if (win) { try { win.document.open(); win.document.write('<!DOCTYPE html><html><body style="font-family:system-ui;background:#0b1d3a;color:#f2f6ff;padding:24px"><h1>Open failed</h1><p>' + esc(msg) + '</p></body></html>'); win.document.close(); } catch (_) {} }
                else showDeliveryPreview(rev.title || 'your build', '<!DOCTYPE html><html><body style="font-family:system-ui;background:#0b1d3a;color:#f2f6ff;padding:24px"><h1>Open failed</h1><p>' + esc(msg) + '</p></body></html>');
            }
        }

        // Download (v2.42): a bundle review downloads a real ZIP —
        // manifest.json plus every assembled file at its path — assembled
        // on demand with pinned assets re-verified. Failure is loud and
        // downloads nothing. Non-bundle deliveries keep the prior behavior.
        async function downloadDelivery(id) {
            const rev = appState.reviews.find(r => r.id === id);
            /* Release law: download only at director-approved or
               beyond, bound to root+manifest+ZIP hash. Forged status,
               chair/Operator approval, denied, or changed bytes lock. */
            const __dlGateOk = rev && rev.bundle ? releaseGateOk(rev, 'download') : artifactDownloadOk(rev);
            if (!__dlGateOk) { alert('Download stopped: test this exact build in the Testing Room and approve that exact version first. Chair/Operator approval, prose, rejected, denied, or changed bytes cannot download.'); return; }
            if (!rev || !rev.content) return;
            if (!parseBundle(rev.content)) {
                if (typeof window.__idirectorContainsSecret !== 'function' || window.__idirectorContainsSecret(rev.content)) {
                    alert('Download stopped: this delivery looks like it contains a secret, so nothing was downloaded. Remove it and deliver again.');
                    return;
                }
                const blob = new Blob([rev.content], { type: 'text/html' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = rev.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) + '.html';
                document.body.appendChild(a);
                a.click();
                a.remove();
                return;
            }
            try {
                /* Delivery never rebuilds: assembly here is an equality
                   oracle against the frozen release manifest. No checker
                   or Devon verdict is re-run at download; a mismatch
                   refuses and mints nothing. The ZIP container hash must
                   equal the hash bound at Director approval. */
                const rel = rev.release;
                const asm = await __assembleFrozenOracle(rev);
                if (!asm.ok) throw new Error(asm.errors.join('; '));
                if (!__relOracleMatches(asm, rel)) throw new Error('packaged files do not hash-equal the exact version you approved, so nothing was downloaded. Ask the team to redeliver.');
                var __secretFile = (asm.files || []).find(function (f) {
                    return (/(^|\/)[^/]*\.env(\.[^/]+)?$/i.test(f.path || '') && !/\.(example|sample|template)$/i.test(f.path || '')) ||
                        (typeof window.__idirectorContainsSecret === 'function' && window.__idirectorContainsSecret(f.content || '')) ||
                        /\bIDR(?:-[A-Z0-9]{4}){4}\b/.test(f.content || '') || /\bIDIR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/.test(f.content || '');
                });
                if (__secretFile) throw new Error(__secretFile.path + ' looks like it contains a secret, so nothing was downloaded. Remove it and deliver again.');
                /* Manifest is frozen at mint/approval — never mutated
                   at download time. */
                const blob = buildBundleZip(asm);
                const zipBytes = new Uint8Array(await blob.arrayBuffer());
                const zipSha256 = __sha256BytesHexSync(zipBytes);
                const filename = String(asm.project || rev.title).replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) + '.zip';
                const ruled = transitionRelease(rev, 'zip-downloaded', { zipSha256: zipSha256,
                    bytes: zipBytes.length, filename: filename, source: 'download', by: 'Director' });
                if (!ruled.ok) throw new Error(ruled.reason);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
                logActivity('ZIP downloaded for "' + rev.title + '" — exact approved version, receipt recorded.', 'success');
                if (typeof renderDeliveryControls === 'function') renderDeliveryControls();
            } catch (e) {
                alert('Download failed: ' + (e && e.message ? e.message : e));
            }
        }

        // Teammate Chat (real Gemini replies)
        function loadChatHistories() {
            try {
                const stored = localStorage.getItem(CHAT_LS_KEY);
                if (stored) chatHistories = JSON.parse(stored);
            } catch (e) { chatHistories = {}; }
            appState.teammates.forEach(m => { if (!chatHistories[m.name]) chatHistories[m.name] = []; });
        }

        function saveChatHistories() {
            try { localStorage.setItem(CHAT_LS_KEY, JSON.stringify(chatHistories)); } catch (e) {}
        }

        function renderChatSidebar() {
            const list = document.getElementById('chat-teammate-list');
            if (!list) return;
            list.innerHTML = '';
            chainOrderedTeammates().forEach(m => {
                const btn = document.createElement('button');
                btn.className = 'w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-all flex items-center space-x-2 ' + (activeChatTeammate === m.name ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200');
                btn.innerHTML = '<span class="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-slate-950 border border-slate-700 flex items-center justify-center ' + avatarMoodClass(m.name) + '">' + avatarFor(m) + '</span><span><span class="block font-bold">' + esc(m.name) + '</span><span class="block text-[10px] opacity-70">' + esc(m.role) + '</span></span>';
                btn.onclick = () => { activeChatTeammate = m.name; renderChatSidebar(); renderChatMessages(); };
                list.appendChild(btn);
            });
        }

        function renderChatMessages() {
            const mate = appState.teammates.find(m => m.name === activeChatTeammate) || appState.teammates[0];
            if (!mate) return;
            const nameEl = document.getElementById('chat-teammate-name');
            const descEl = document.getElementById('chat-teammate-desc');
            if (nameEl) nameEl.innerText = mate.name;
            if (descEl) descEl.innerText = mate.role + ' · ' + (((typeof engineLabelFor === 'function') ? engineLabelFor(mate) : (mate.model || appState.defaultModel)) || 'team brain');
            const container = document.getElementById('chat-messages');
            if (!container) return;
            container.innerHTML = '';
            const msgs = chatHistories[mate.name] || [];
            if (!msgs.length) {
                container.innerHTML = '<p class="text-xs text-slate-500 italic">No messages yet. Say hello to ' + esc(mate.name) + '.</p>';
                return;
            }
            msgs.forEach(msg => {
                const div = document.createElement('div');
                const isUser = msg.sender === 'user';
                div.className = isUser ? 'bg-indigo-600/20 border border-indigo-500/30 rounded-xl p-3 shadow ml-12' : 'bg-slate-900/60 border border-slate-800/80 rounded-xl p-3 shadow mr-12';
                div.innerHTML = '<div class="flex items-center justify-between mb-1"><span class="text-xs font-bold ' + (isUser ? 'text-indigo-300' : 'text-emerald-300') + '">' + esc(isUser ? 'You' : msg.sender) + '</span><span class="text-[10px] text-slate-500 font-mono">' + esc(msg.time || '') + '</span></div><p class="text-xs text-slate-200 whitespace-pre-wrap">' + esc(msg.text) + '</p>';
                container.appendChild(div);
            });
            container.scrollTop = container.scrollHeight;
        }

        async function sendChatMessage() {
            const input = document.getElementById('chat-input');
            const text = input.value.trim();
            if (!text) return;
            const mate = appState.teammates.find(m => m.name === activeChatTeammate) || appState.teammates[0];
            if (!mate) return;
            input.value = '';
            if (!chatHistories[mate.name]) chatHistories[mate.name] = [];
            chatHistories[mate.name].push({ sender: 'user', text: text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
            saveChatHistories();
            renderChatMessages();
            const brain = resolveBrainFor(mate.name);
            if (!brain.key && !hasAnyBrainKey()) {
                chatHistories[mate.name].push({ sender: mate.name, text: 'Hello! I need an API key before I can reply — paste my own free key in the Brain tab (or save the shared key).', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
                saveChatHistories();
                renderChatMessages();
                return;
            }
            const recent = chatHistories[mate.name].slice(-6).map(m => (m.sender === 'user' ? 'User' : mate.name) + ': ' + m.text).join('\n');
            try { if (window.AgentFS) { await AgentFS.ready; await AgentFS.ensureSeat(mate); } } catch (e) {}
            const prompt = ((window.AgentFS && AgentFS.contextFor(mate, null)) || '') + '\nYou are ' + mate.name + ', a ' + mate.role + ' powered by engine ' + ((typeof engineLabelFor === 'function') ? engineLabelFor(mate) : (mate.model || brain.model)) + '.\nShared Memory & Guidelines:\n' + sharedMemoryText(text + '\n' + recent) + '\n\nRecent conversation:\n' + recent + '\n\nReply to the user as ' + mate.name + ' in plain, friendly English.';
            try {
                const reply = await brainGenerate(prompt, brain);
                chatHistories[mate.name].push({ sender: mate.name, text: reply, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
                talkingTeammate = mate.name; renderChatSidebar();
                setTimeout(function () { if (talkingTeammate === mate.name) { talkingTeammate = null; renderChatSidebar(); } }, 3000);
            } catch (err) {
                chatHistories[mate.name].push({ sender: mate.name, text: 'Could not be done: ' + (err.message || String(err)), time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
            }
            saveChatHistories();
            renderChatMessages();
        }

        // Device Modal Controller (Workstation & Phone OS)
        let activeDeviceMember = null;

        function openDevice(memberName) {
            activeDeviceMember = appState.teammates.find(m => m.name === memberName);
            if (!activeDeviceMember) { alert('That teammate is not on the team, so there is no work preview to open.'); return; }
            ['phone-feed', 'phone-browser', 'device-file-viewer'].forEach(function (id) {
                var stale = document.getElementById(id); if (stale) stale.remove();
            });
            var lock = document.getElementById('phone-lockscreen');
            if (lock) { lock.classList.add('hidden'); lock.style.opacity = '0'; }

            document.getElementById('device-title').innerText = `${activeDeviceMember.name}'s work`;
            document.getElementById('device-subtitle').innerText = `Preview of ${activeDeviceMember.name}'s dispatches and deliveries — not a connected device.`;
            document.getElementById('device-avatar-container').innerHTML = avatarFor(activeDeviceMember);
            document.getElementById('device-avatar-container').className = 'w-7 h-7 rounded-full bg-indigo-900 flex items-center justify-center overflow-hidden border border-indigo-500 ' + avatarMoodClass(activeDeviceMember.name);

            document.getElementById('device-modal').classList.remove('hidden');
            switchDeviceView('computer');
        }

        function closeDeviceModal() {
            document.getElementById('device-modal').classList.add('hidden');
        }

        function switchDeviceView(viewType) {
            if (viewType === 'computer') {
                document.getElementById('view-computer').classList.remove('hidden');
                document.getElementById('view-phone').classList.add('hidden');
                document.getElementById('btn-view-computer').className = 'px-3 py-1 rounded-md bg-indigo-600 text-white font-medium transition-all';
                document.getElementById('btn-view-phone').className = 'px-3 py-1 rounded-md text-slate-400 hover:text-white transition-all';
            } else {
                document.getElementById('view-computer').classList.add('hidden');
                document.getElementById('view-phone').classList.remove('hidden');
                document.getElementById('btn-view-phone').className = 'px-3 py-1 rounded-md bg-indigo-600 text-white font-medium transition-all';
                document.getElementById('btn-view-computer').className = 'px-3 py-1 rounded-md text-slate-400 hover:text-white transition-all';
            }
        }

        function switchComputerTab(tab) {
            ['browser', 'files', 'terminal'].forEach(t => {
                document.getElementById(`comp-panel-${t}`).classList.add('hidden');
                document.getElementById(`comp-tab-${t}`).className = 'px-3 py-1 rounded text-xs font-medium text-slate-400 hover:text-slate-200';
            });
            document.getElementById(`comp-panel-${tab}`).classList.remove('hidden');
            document.getElementById(`comp-tab-${tab}`).className = 'px-3 py-1 rounded text-xs font-medium bg-indigo-600/20 text-indigo-300 border border-indigo-500/30';
        }

        function executeTerminalCommand(inputEl) {
            const cmd = inputEl.value.trim();
            if (!cmd) return;
            const output = document.getElementById('terminal-output');
            var safe = cmd.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            output.innerHTML += `<br><span class="text-indigo-400">$ ${safe}</span><br>&gt; Not run — this preview lists dispatches; it is not a shell.`;
            inputEl.value = '';
            output.scrollTop = output.scrollHeight;
        }

        function unlockPhone() {
            document.getElementById('phone-lockscreen').style.opacity = '0';
            setTimeout(() => {
                document.getElementById('phone-lockscreen').classList.add('hidden');
            }, 300);
        }

        // Modals: New Task, Teammate, Recurring
        function openNewTaskModal() {
            const select = document.getElementById('new-task-assignee');
            select.innerHTML = '';
            appState.teammates.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.name;
                opt.innerText = m.name + ' (' + m.role + ')';
                select.appendChild(opt);
            });
            document.getElementById('modal-new-task').classList.remove('hidden');
        }
        function closeNewTaskModal() { document.getElementById('modal-new-task').classList.add('hidden'); }
        function submitNewTask() {
            const title = document.getElementById('new-task-title').value.trim();
            const brief = document.getElementById('new-task-brief').value.trim();
            const assignee = document.getElementById('new-task-assignee').value;
            const status = document.getElementById('new-task-status').value;
            if (!title) return alert('Please enter a task title.');
            const mate = appState.teammates.find(m => m.name === assignee);

            appState.tasks.push({
                id: Date.now(),
                opId: 'op-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
                title: title,
                brief: brief,
                assignee: assignee,
                status: status,
                model: mate ? mate.model : appState.defaultModel
            });
            logActivity(`Task "${title}" created and assigned to ${assignee}.`, 'success');
            closeNewTaskModal();
            document.getElementById('new-task-title').value = '';
            document.getElementById('new-task-brief').value = '';
            renderDispatchBoard();
            const newTask = appState.tasks[appState.tasks.length - 1];
            if (window.logFeed) logFeed('task', 'Director', 'Task created: "' + title + '" for ' + assignee + '.', newTask.id, null);
            try { switchTab('project'); } catch (e) {}
            if (status === 'queued' || status === 'working') executeDispatch(newTask);
        }

        // Distinct drawn face per teammate, picked by name so the same person keeps the same face.
        function newTeammateFace(name) { return generateAvatarSVG(name); }

        function showRoleSkills() {
            var sel = document.getElementById('new-team-role');
            var box = document.getElementById('new-team-skills');
            if (!sel || !box) return;
            var sk = skillsForRole(sel.value);
            box.innerHTML = sk.map(function (s) { return '<span class="text-[10px] bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30" title="' + esc(s.desc || '') + '">' + esc(s.name) + '</span>'; }).join('');
        }
        function openNewTeammateModal() { document.getElementById('modal-new-teammate').classList.remove('hidden'); showRoleSkills(); }
        function closeNewTeammateModal() { document.getElementById('modal-new-teammate').classList.add('hidden'); }
        function submitNewTeammate() {
            // Round 9: a hire queued by the Operator carries its own
            // name/role/skills on window.__pendingHire, because a hired
            // role (e.g. "App Store Publisher") has no option in the
            // role select and no entry in ROLE_SKILLS.
            var pendingHire = (typeof window !== 'undefined') ? (window.__pendingHire || null) : null;
            if (typeof window !== 'undefined') window.__pendingHire = null;
            const name = pendingHire ? pendingHire.name : document.getElementById('new-team-name').value.trim();
            const role = pendingHire ? pendingHire.role : document.getElementById('new-team-role').value.trim();
            const model = pendingHire ? (pendingHire.model || document.getElementById('new-team-model').value) : document.getElementById('new-team-model').value;
            if (!name || !role) return alert('Please fill in all teammate fields.');
            if (appState.teammates.some(function (m) { return m.name === name; })) { logActivity('Teammate ' + name + ' is already on the team — not added twice.', 'info'); closeNewTeammateModal(); renderTeamRoster(); return; }

            const svg = generateAvatarSVG(name);

            var hireSkills = (pendingHire && pendingHire.skills && pendingHire.skills.length) ? pendingHire.skills : null;
            appState.teammates.push({ name, role, model, avatarSvg: svg, skills: hireSkills || skillsForRole(role), hired: !!hireSkills });
            try { if (window.AgentFS) AgentFS.ready.then(function () { return AgentFS.ensureSeat(appState.teammates[appState.teammates.length - 1]); }); } catch (e) {}
            logActivity(`New teammate ${name} (${role}) added to roster.`, 'success');
            closeNewTeammateModal();
            document.getElementById('new-team-name').value = '';
            document.getElementById('new-team-role').value = 'Software Engineer'; showRoleSkills();
            renderTeamRoster();
        }

        function openNewRecurringModal() { document.getElementById('modal-new-recurring').classList.remove('hidden'); }
        function closeNewRecurringModal() { document.getElementById('modal-new-recurring').classList.add('hidden'); }
        function submitNewRecurring() {
            const title = document.getElementById('new-rec-title').value.trim();
            const schedule = document.getElementById('new-rec-schedule').value.trim();
            if (!title || !schedule) return alert('Please fill in all recurring workflow fields.');

            appState.recurring.push({ id: Date.now(), title, schedule, status: 'active' });
            logActivity(`Recurring workflow "${title}" scheduled.`, 'success');
            closeNewRecurringModal();
            document.getElementById('new-rec-title').value = '';
            document.getElementById('new-rec-schedule').value = '';
            renderRecurring();
        }

        // Initialize App on load
        window.onload = function() {
            loadBrainConfig();
            loadSharedMemory();
            loadChatHistories();
            renderDispatchBoard();
            renderTeamRoster();
            renderReviews();
            renderRecurring();
            renderChannels();
            renderActivityLog();
            
            // v2.49 live phone clock + date (was a stale hard-coded
            // date). Updates every 20s from the real clock.
            function __phoneClock() {
                const now = new Date();
                const lockTime = document.getElementById('lock-time');
                if (lockTime) lockTime.innerText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const lockDate = document.getElementById('lock-date');
                if (lockDate) lockDate.innerText = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
            }
            __phoneClock();
            setInterval(__phoneClock, 20000);
        };
