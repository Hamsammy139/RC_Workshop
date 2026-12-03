/* Look (v0.14.0, Release C): one header for the whole page.
   The tabs are grouped in the header (Armor, Chassis parts, Scale details, the set) and the open tab's purpose is one line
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
    bodyMount: "Body mounts: a block on the chassis and a post you can set to any body height.",
    batteryTray: "A battery tray that bolts to the rails and holds the pack with a strap or a lid.",
    standoff: "Standoffs, spacers, shims and washers.",
    links: "Suspension links: straight or bent, with heads bored for the rod ends.",
    geometry: "Link geometry: roll center, roll steer, anti-squat and flex limits for a 4-link or a 3-link with a panhard.",
    gear: "Spur, helical, herringbone and ring gears, single or as a meshing pair.",
    accessories: "Scale cargo and trail gear for the bed or the roof rack.",
    plate: "A scale license plate with raised lettering.",
    assembly: "Every part of the set together: check the fit, then export the set's ZIP."
  };
  L.PURPOSE = PURPOSE;
  L.tabShown = t => { const p = $s("tabPurpose"); if (p) p.textContent = PURPOSE[t] || ""; };
  L.init = () => {
    // the tag chips (the tab's own tag, e.g. "A88be6e") leave the hidden per-tab titles and lead the tab's tool row
    document.querySelectorAll('.appPane [id$="-phead"] > h1 .atag').forEach(tag => { const head = tag.closest('[id$="-phead"]'); head.insertBefore(tag, head.firstChild); tag.classList.add("lkTag"); });
    const cur = document.querySelector("#tabBar button.active");
    L.tabShown(cur ? cur.dataset.tab : "skid");
  };
  return L;
})();
