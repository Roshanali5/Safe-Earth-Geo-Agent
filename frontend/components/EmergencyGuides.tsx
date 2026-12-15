"use client";

// Offline emergency guides and HSE checklists. All content is bundled
// into the web app, so these screens keep working after the page has
// loaded once, even if the internet drops. General first-aid and
// safety principles only: not medical advice, not a diagnosis, and
// never a promise that any place is safe.

type Guide = {
  id: string;
  title: string;
  first: string;
  steps: string[];
  avoid: string[];
};

const GUIDES: Guide[] = [
  {
    id: "bleeding",
    title: "Heavy bleeding",
    first: "Call your local emergency number, or send someone to call.",
    steps: [
      "Press firmly on the wound with a clean cloth, towel or clothing. Keep pressing.",
      "If blood soaks through, add more cloth on top. Do not remove the first cloth.",
      "Raise the injured arm or leg above heart level if you can do so without more pain.",
      "Keep the person warm and still until help arrives. Talk to them calmly.",
    ],
    avoid: [
      "Do not remove an object stuck in the wound. Press around it instead.",
      "Do not give food or drink if the person is drowsy or badly injured.",
    ],
  },
  {
    id: "blast",
    title: "After a blast or explosion",
    first: "Move away from the site if you can do so safely. There may be a second danger, fire or falling debris.",
    steps: [
      "Get behind solid cover, away from glass and damaged buildings.",
      "Call your local emergency number and say the place, what happened, and how many people are hurt.",
      "Help only if it is safe for you. Press on heavy bleeding, keep injured people warm and still.",
      "Do not touch unknown objects, wires or leaking fuel. Keep others back.",
      "If you cannot move, stay low, cover your head and call or shout for help.",
    ],
    avoid: [
      "Do not crowd around the site or film instead of calling for help.",
      "Do not re-enter a damaged building for belongings.",
    ],
  },
  {
    id: "accident",
    title: "Road accident",
    first: "Make the scene safe first: hazard lights, warning triangle if you have one, people off the road.",
    steps: [
      "Call your local emergency number with the road, nearest landmark and number of injured people.",
      "Do not move an injured person unless fire, fuel or traffic puts them in immediate danger.",
      "Press on heavy bleeding. Keep the person warm and reassure them.",
      "If the person is not breathing normally and you are trained, start CPR and follow the emergency operator.",
    ],
    avoid: [
      "Do not remove a helmet unless breathing is blocked and you know how.",
      "Do not give food or drink to a seriously injured person.",
    ],
  },
  {
    id: "bite",
    title: "Animal bite",
    first: "Wash the wound with soap and clean running water for at least 15 minutes.",
    steps: [
      "Cover with a clean cloth and go to a hospital or clinic the same day.",
      "Ask about rabies vaccination and tetanus. Do not wait for symptoms.",
      "Note what animal it was, where, and whether it was a pet or stray. Tell the doctor.",
      "Watch for redness, swelling, pain or fever in the following days and return if they appear.",
    ],
    avoid: [
      "Do not apply herbs, soil, oil or a tight bandage on the bite.",
      "Do not try to catch the animal yourself.",
    ],
  },
  {
    id: "flood",
    title: "Flood water rising",
    first: "Move to higher ground early. Do not wait to see how high it gets.",
    steps: [
      "Take documents, medicine, phone, water and warm clothing if you can do so quickly.",
      "Turn off electricity and gas only if you can reach the switch with dry hands and dry feet.",
      "Use the Find help screen for shelters on higher ground when you have internet.",
      "After water falls, avoid touching flood water with open cuts and wash hands often.",
    ],
    avoid: [
      "Never walk or drive through moving flood water. A small depth can knock you down or stall a vehicle.",
      "Do not touch electrical equipment while standing in water.",
    ],
  },
  {
    id: "heat",
    title: "Extreme heat",
    first: "Move the person to shade or a cool room and loosen tight clothing.",
    steps: [
      "Give small sips of water if the person is awake and able to swallow.",
      "Cool the skin with wet cloths and fanning. Focus on neck, armpits and groin.",
      "Call emergency help at once if the person is confused, vomiting, very hot and dry, or faints.",
      "Rest workers, students and older people during the hottest hours. Plan shade and water breaks.",
    ],
    avoid: [
      "Do not give alcohol or very sugary drinks.",
      "Do not leave children, older people or animals in a parked vehicle.",
    ],
  },
];

const HSE_GROUPS: { title: string; who: string; checks: string[] }[] = [
  {
    title: "Labourers and site workers",
    who: "Construction, factories, warehouses, delivery and field teams",
    checks: [
      "Helmet, gloves, eye and ear protection matched to the task, worn every time.",
      "Water, shade and rest breaks planned before the shift, not after someone falls ill.",
      "Ladders, scaffolds, cables and machines checked before use. Report damage at once.",
      "One named person per shift knows the emergency number and the nearest hospital.",
    ],
  },
  {
    title: "Schools, colleges and universities",
    who: "Students, teachers and campus staff",
    checks: [
      "Clear exit routes, practised evacuation drill, and a known assembly point.",
      "First-aid kit, trained first aiders and emergency contacts visible in each building.",
      "No blocked corridors or locked exits during class hours.",
      "Heat, flood and storm plans shared with students before the season starts.",
    ],
  },
  {
    title: "Home and family",
    who: "Every household, including older people and children",
    checks: [
      "Smoke alarm tested, gas and electricity shut-off points known to adults.",
      "Emergency bag: documents, medicine, water, torch, phone charger, warm clothing.",
      "Children know the emergency number, home address and a safe meeting place.",
      "Medicines, cleaning chemicals and sharp tools stored away from children.",
    ],
  },
  {
    title: "Offices and project teams",
    who: "Managers, project teams and remote workers",
    checks: [
      "Fire exits, extinguishers and first aiders listed and checked on a schedule.",
      "Trip hazards, trailing cables and overloaded sockets fixed, not worked around.",
      "Lone and travelling workers check in on an agreed schedule.",
      "Incidents and near misses recorded and reviewed, without blame, so they do not repeat.",
    ],
  },
];

export function EmergencyGuides() {
  return (
    <section className="screen-panel" aria-label="Offline emergency guides">
      <h2>Emergency guides, works offline</h2>
      <p className="muted">
        These guides are built into the app, so they stay available after
        the page has loaded once, even without internet. They give calm,
        general first steps. They do not replace emergency services or a
        doctor. In immediate danger, call your local emergency number
        first.
      </p>
      <div className="guide-grid">
        {GUIDES.map((guide) => (
          <details key={guide.id} className="guide-card">
            <summary>{guide.title}</summary>
            <p className="guide-first">{guide.first}</p>
            <ol>
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="guide-avoid-title">Avoid</p>
            <ul>
              {guide.avoid.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}

export function HseChecklists() {
  return (
    <section className="screen-panel" aria-label="HSE safety checklists">
      <h2>HSE safety for everyone</h2>
      <p className="muted">
        Health, Safety and Environment measures for all humanity groups,
        not one specific group. Prevention first: most emergencies become
        smaller when these checks are done before anything happens.
      </p>
      <div className="guide-grid">
        {HSE_GROUPS.map((group) => (
          <article key={group.title} className="guide-card guide-card-open">
            <h3>{group.title}</h3>
            <p className="muted">{group.who}</p>
            <ul className="check-list">
              {group.checks.map((check) => (
                <li key={check}>{check}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
