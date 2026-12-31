/* Look (v0.14.0, Release C): one header for the whole page.
   The tabs are grouped in the header (Armor, Body, Chassis parts, Scale details, the set) and the open tab's purpose is one line
   under them. Each tab's own title block (its title, its subtitle and version) is hidden by CSS; its tag chip moves out of
   the hidden title so it still shows. The version lives in the page title's tooltip and the Guide's What's new. */
const Look = (() => {
  "use strict";
  const L = {};
  const $s = id => document.getElementById(id);
  const PURPOSE = {
    skid: "The centre skid plate that bolts between the frame rails.",
    slider: "Rock sliders that bolt to the frame rails or to the body.",
    bumper: "A front bumper: two mount plates on the rails, with crossing bars or a one-piece body.",
    rearBumper: "A rear bumper on the same mount plates, at the back of the rails.",
    flatbed: "A work-truck bed that bolts to the frame rails behind the cab, checked against the tires. Click a part in the view for its print size and weight.",
    bodyMount: "Body mounts: a block on the chassis and a post you can set to any body height.",
    // v0.19.0: the Body mounts tab's other two mounts (one pane, its mount style picks the line)
    railSaddle: () => (typeof Shell !== "undefined" && Shell.mountKind && Shell.mountKind() === "brace") ? "A flat bar with two bolts at each end that ties two chassis mount points together."
      : "Drops over a frame rail, bolts through it, and holds the body on a post: measured from a rail hole, across the rail and up from its top.",
    batteryTray: "A battery tray that bolts to the rails and holds the pack with a strap or a lid.",
    standoff: "Standoffs, spacers, shims and washers.",
    links: "Suspension links: straight or bent, with heads bored for the rod ends.",
    gearing: "Gearing: final drive, top speed, and the pinion that suits a new tire size.",
    weight: "Weight & tip: balance, centre of gravity height, and the angles where the truck tips over.",
    bodyKit: "Top clip, bumper mount, vents and rear mount. The clip and bumper mount resize to fit another chassis.",
    geometry: "Link geometry: roll centre, roll steer, anti-squat and flex limits for a 4-link or a 3-link with a panhard.",
    gear: "Spur, helical, herringbone and ring gears, single or as a meshing pair. Print them flat, chamfered face down.",
    accessories: "Scale cargo and trail gear for the bed or the roof rack.",
    plate: "A scale license plate with raised lettering.",
    assembly: "Every part of the set together: check the fit, then export the set's ZIP."
  };
  L.PURPOSE = PURPOSE;
  L.tabShown = t => { const p = $s("tabPurpose"), v = PURPOSE[t]; if (p) p.textContent = (typeof v === "function" ? v() : v) || ""; }; // v0.19.0: a line may depend on the pane
  L.init = () => {
    // the tag chips (the tab's own tag, e.g. "A88be6e") leave the hidden per-tab titles and lead the tab's tool row
    document.querySelectorAll('.appPane [id$="-phead"] > h1 .atag').forEach(tag => { const head = tag.closest('[id$="-phead"]'); head.insertBefore(tag, head.firstChild); tag.classList.add("lkTag"); });
    const cur = document.querySelector("#tabBar button.active");
    L.tabShown(cur ? cur.dataset.tab : "skid");
  };
  return L;
})();
