import pathlib,re,sys
s=(pathlib.Path(__file__).resolve().parents[2]/'js/app-05.js').read_text()
checks=[
 ('landing fn','opRunLandingChain' in s),
 ('route before build',s.index('await opRunLandingChain')<s.index('await opRunBuildPlan')),
 ('3 prose briefs five team',len(re.findall(r"^\s+(?:Maya|Leo|Aria): \[",s,re.M))==3),
 ('removed exact','REMOVED exact' in s and 'Elias, Clara, Marcus, Soren, Zoe, Ivy' in s and "OP_ALL_SEATS = ['Maya', 'Aria', 'Leo', 'Finn', 'Devon']" in s),
 ('assistant seat',"{ seat: 'Assistant' }" in s),
 ('bundle required landing','buildTask.requireBundle = true' in s),
 ('explicit build skill',"'Build project bundle'" in s),
 ('approval chair','buildTask.approvalChair = true' in s),
 ('unknowns honest','never invented address/phone/hours/prices' in s),
]
for n,ok in checks: print(('PASS' if ok else 'FAIL'),n)
print(f"{sum(ok for _,ok in checks)}/{len(checks)}")
sys.exit(0 if all(ok for _,ok in checks) else 1)
