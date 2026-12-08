import re, sys, json, os
src = sys.argv[1]; out = sys.argv[2]
names = """accessibility_new add add_circle arrow_back arrow_downward arrow_upward badge bar_chart block bug_report calendar_month cancel check check_circle chevron_left chevron_right close cloud_done cloud_off construction delete edit edit_note error expand_more fact_check fitness_center flag folder_open group history hourglass_empty hourglass_top image info link lock logout menu movie pending perm_media play_arrow publish radio_button_checked radio_button_unchecked refresh remove remove_circle restart_alt restaurant save schedule science search settings_backup_restore smart_toy space_dashboard star table task_alt toggle_off toggle_on tune undo unfold_more unpublished upload view_in_ar visibility visibility_off warning workspace_premium""".split()
ALIAS={'expand_more':'keyboard_arrow_down','remove_circle':'do_not_disturb_on'}
def path(fn):
    base=fn[:-4]; suf=''
    if base.endswith('-fill'): base=base[:-5]; suf='-fill'
    fn=ALIAS.get(base,base)+suf+'.svg'
    s = open(os.path.join(src, fn)).read()
    ds = re.findall(r'<path d="([^"]+)"', s)
    assert len(ds) == 1, fn
    return ds[0]
lines = []
for n in names:
    d = path(n + '.svg')
    f = path(n + '-fill.svg')
    lines.append(f"  {n}: {{ d: {json.dumps(d)}" + (f", fill: {json.dumps(f)}" if f != d else "") + " },")
hdr = """/* GENERATED from @material-symbols/svg-300 0.50.0 (rounded, weight 300), Apache-2.0 (licence in src/shared/ui/icons.LICENSE).
   Material Symbols Rounded is the one icon family of the workoutIQ design system. The paths are bundled so the admin never
   fetches icons at runtime. To add an icon: add its name to the list in the generator and regenerate (see FEATURES.md). */
export type IconPath = { d: string; fill?: string };

export const ICON_PATHS = {
"""
open(out, 'w').write(hdr + "\n".join(lines) + "\n} as const satisfies Record<string, IconPath>;\n\nexport type IconName = keyof typeof ICON_PATHS;\n")
print(len(names))
