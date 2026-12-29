# Sthir Discernment Lab Specification

## Purpose

Recreate the school and college student assessment from public release 10, scoring version `student-v1`. A student answers three interest questions, works through one decision, and receives a breakdown of choice quality and action planning. The exercise measures performance on a simulated case. It cannot establish career fit, actual follow-through or improvement after a workshop.

**Example journey** — Build a game → test plant growth → get something working → Builder wins 2–1 → sign in → investigate a robot’s missed turn → design a pilot → review the evidence behind each score.

**Use for generation** — Place this file at `openspec/specs/sthir-discernment-lab/spec.md`. Implement the requirements below. Appendix A contains the complete machine-readable content pack, including exact option IDs and a completed test fixture. Appendix B contains the database schema. The document contains answer keys and is intended for implementers.

| Scope | Release behavior |
|---|---|
| Open | Public introduction, three starters, dispositions and Sthir account access |
| Signed in | One active pre-session attempt, automatic scoring, saved history, JSON download and retakes |
| Closed | Post-session and follow-up forms, even through direct links or save requests |
| Outside this release | Facilitator codes, scheduled unlocks, before/after comparisons and additional telemetry |

## Requirements

### Requirement: Student entry and navigation

The portal SHALL open without a ChatGPT login. Use the Sthir mark, white background, purple #542078, orange accents, Noka headings and Work Sans body text. Show Home, Dispositions and Sign in or Sign out. Show Results only when a completed attempt exists. Explain the 8–10 minute estimate and absence of a timer. Use keyboard-operable controls, readable wrapping labels, visible focus and single-column layouts on narrow screens. Give every stage a title and progress indicator.

#### Scenario: First visit

- **WHEN** a visitor opens the root or a pre-session link without a saved run
- **THEN** show question 1 of 3, explain that answers select a case without affecting scores, and offer sign-in.
- **AND** allow access to the six rubric descriptions and their disposition mappings through Dispositions.

#### Scenario: Returning home

- **WHEN** a student selects Home or the brand from Results
- **THEN** show the current case and status with Continue or Retake and access to completed results.
- **AND** preserve saved progress. An unknown hash or inaccessible Results or Retake route falls back to Home.

### Requirement: Deterministic case assignment

The system SHALL render the three entries in `starters` one at a time in array order. Each option is a [key, label] pair. Advance on choice. Back replaces a previous answer. Keep starter answers in memory and store only the matched case ID in a new run. Count one vote per nonempty key. Return the key with at least two votes, otherwise return `exploring`. Empty strings never vote. No demographic, confidence, timing or browsing signal influences matching.

| Interest | Key | Assigned case |
|---|---|---|
| Builder | builder | The robot that misses a turn |
| Creative | creative | The poster nobody can read |
| Researcher | research | The noisy study room |
| Founder | founder | The student pop-up shop |
| Helper | helper | The student garden team |
| Explorer | exploring | The student repair café |

#### Scenario: Matching with uncertainty

- **WHEN** the keys are builder, empty, builder
- **THEN** assign builder. Two equal nonempty keys always win, regardless of order.

#### Scenario: No majority

- **WHEN** three keys differ, only one vote exists or all answers are unsure
- **THEN** assign exploring. Across all 216 ordered combinations each named interest wins 16 and exploring wins 136. These are combination counts, not observed student frequencies.

### Requirement: Account gate and recovery

The portal SHALL retain the pending match through its own email and password dialog. Offer registration, login, a 30-day opt-in and a close control. Normalize email by trimming and lowercasing. Allow up to 254 email characters. Require 15–128 password characters at registration. Verify the session by reading the journey and matching the returned account ID before treating the student as signed in.

#### Scenario: Successful sign-in

- **WHEN** a verified account has no run and a pending match exists
- **THEN** start that case at stage 1 with a fresh UUID, empty opened list and empty answer objects.
- **AND** if a run already exists, resume the unfinished one or show Home for a completed one. Never silently replace it with the pending match.

#### Scenario: Session cannot be read

- **WHEN** authentication succeeds but the browser does not retain the session
- **THEN** keep the dialog open, explain the cookie issue and offer opening the portal directly in a new tab.

#### Scenario: Expiry and logout

- **WHEN** a standard session reaches 12 hours, an opted-in session reaches 30 days, or the student signs out
- **THEN** stop serving private results for that session. On explicit logout, flush pending writes, confirm before discarding unsynced work and revoke the current session.

### Requirement: Five-stage assessment generation

The system SHALL bind one immutable `caseId` per attempt to `studentCases`. Use the expanded content in Appendix A without generating new questions, changing choice order or revealing answer keys. Show the brief and the relevant `labStages` instructions. Require one answer per radio group. Use zero-based string indices for ordered choices and confidence. Persist inputs on change. Continue advances one stage, focuses its heading and returns to the top.

| Step | Render and capture | Stored values |
|---|---|---|
| 1 · First instinct | Ask what to try first from choices, then how sure the student feels | first.decision, first.confidence |
| 2 · Evidence desk | Show five titles and source types. Reveal text only on opening. Permit continuing with zero to three sources | opened in click order |
| 3 · System map | Sort all three facts as observed or assumed. Show chain.start, then ask what happens next and what it could cause | framing.fact0 through fact2, middle, end |
| 4 · New information | Show update and the initial call. Repeat choices, ask for supporting reason, what would trigger reconsideration, and confidence | update.decision, reason, recheck, confidence |
| 5 · Pilot builder | Show revised call. Render planOptions in order and offer an optional real-world next step up to 1,500 characters | plan.pilot, measure, threshold, owner, when, review, personal |

#### Scenario: Evidence allowance

- **WHEN** three distinct sources have been opened
- **THEN** show zero remaining credits, keep revealed sources readable and disable unopened ones. Reopening a source never deducts another credit.
- **AND** make the opened notes available in steps 3 and 4. Continuing early earns only the evidence points actually obtained.

#### Scenario: Simulated time budget

- **WHEN** the student selects a pilot, owner or review
- **THEN** update a 120-minute budget. Add slot 75, reminder 20 or dropin 110, plus personal or teammate 15 or group 0, plus 15 for any selected review. Unselected fields add zero.
- **AND** show time remaining or overrun. A 140-minute plan shows 20 minutes over and can still be submitted.

#### Scenario: Completion

- **WHEN** all required final responses are present and the student submits
- **THEN** retain stage 5, write an ISO completion timestamp and trimmed personal response, save and present Results.

### Requirement: Deterministic scoring

The system SHALL award one point per satisfied condition below, with no negative marking. Apply the keys to complete valid runs. Use the same rules for all six cases. Each fact is [statement, correct classification]. The key for indexed answers is `correctByForm.pre`.

| Dimension | Max | Conditions, one point each |
|---|---:|---|
| Evidence search | 3 | opened contains records, voices, operations, counted separately |
| Problem framing | 3 | fact0, fact1 and fact2 each match that case’s classification |
| Systems thinking | 2 | middle equals "0" and end equals "0", scored independently |
| Evidence-based choice | 3 | revised decision "2", reason "1", recheck "0", independently |
| Experiment design | 3 | pilot slot within 120 minutes, measure target, both target and threshold quantified |
| Acting on a plan | 3 | owner personal or teammate, when tomorrow, review capacity |

The first four dimensions sum to **Choice quality /11**. The final two sum to **Action planning /6**. Maximum combined score is 17. Use the disposition descriptions in `labDimensions` without inventing seven separate scores. Do not grade initial preference, confidence, changing one’s mind, optional text or time spent browsing.

#### Scenario: Full marks

- **WHEN** the example run in Appendix A is submitted
- **THEN** return [3,3,2,3,3,3], 11/11 and 6/6 with 105 planned minutes.

#### Scenario: Partial credit

- **WHEN** the example opens only voices and memo, selects measure team, retains quantified and assigns group
- **THEN** return [1,3,2,3,1,2], 9/11 and 3/6 with 90 minutes. A quantified threshold alone earns no point.

### Requirement: Results and history

The system SHALL present both totals, six expandable scores with calculation explanations, the case name and five descriptive observations. Include first source and credit count, whether interviews were opened, whether the decision changed and fit the evidence, initial and final confidence, and planned minutes versus budget. Describe actions in this case without inferring personality or actual future behavior.

#### Scenario: Download an older attempt

- **WHEN** a student selects an earlier dated result and chooses Download results
- **THEN** download `sthir-assessment-results.json` containing `scoringVersion` and `simulation.pre` with the selected run fields, caseName and profile keyed by dimension name, each with score and max.
- **AND** exclude credentials, session tokens, account email and other attempts.

#### Scenario: Retake

- **WHEN** the student completes the three starters again through Retake
- **THEN** archive the completed run and create a fresh stage-1 pre-session run in one conditional write. Keep prior results accessible during the new attempt.
- **AND** do not archive when the student merely opens Retake or leaves before confirming the new match. Prevent duplicate archives on retry.

### Requirement: Closed session boundaries

The system SHALL recognize only #assessment, #pre, #dispositions, #results and #retake. Retakes remain pre-session attempts. Post-session and follow-up have no active route or automatic unlock.

#### Scenario: Direct access

- **WHEN** a student opens #post or #follow
- **THEN** show Home. An authenticated same-origin journey write containing post or follow returns HTTP 403 with “This survey is closed.” Preserve the existing record.

### Requirement: Private account and journey service

The service SHALL isolate progress by authenticated participant and issue private, non-cacheable JSON responses. Require same-origin JSON writes. The reference implementation uses a Worker with a SQLite-compatible DB binding, parameterized queries and the tables in Appendix B.

| Endpoint | Contract |
|---|---|
| POST /api/auth/register or /api/auth/login | email, password, remember, embedded → ok and account ID with session cookie |
| POST /api/auth/logout | embedded → invalidate current token and clear cookie |
| GET /api/journey | signed out returns user null. Signed in returns user with id and email, journey, attempts and integer revision. New accounts start at revision 0 |
| PUT /api/journey | account, revision, journey containing only pre, optional retake true → new revision. Server owns archived attempts |

Use unique salts and scrypt for stored password hashes. Match the existing scrypt settings for compatibility (N 16384, r 8, p 5, 32-byte key, 16 random bytes as hex salt). Store only a SHA-256 digest of each random 32-byte session token. Use the Secure, HttpOnly, host-scoped `__Host-sthir-session` cookie with path /, SameSite Lax in a direct tab and SameSite None with Partitioned in embedded mode. Use a session cookie by default and a 30-day Max-Age only with remember enabled.

#### Scenario: Failed authentication

- **WHEN** a password or email is wrong
- **THEN** give a generic 401 login failure. Reject malformed registration with 400 and duplicate registration with 409. Rate-limit attempts to 12 per email and 50 per network per 15 minutes, returning 429 when exceeded.

#### Scenario: Save and resume

- **WHEN** an input changes
- **THEN** debounce writes by 180 ms, serialize pending snapshots, flush on tab hide and show saving, saved or retry status. Reload the exact stage, selections and opened order after a confirmed save.
- **AND** distinguish the integer server revision from the run’s string rubric version. Insert at revision 0, then increment only on a successful conditional write. An identical replay can return the already committed revision.

#### Scenario: Session conflict or outage

- **WHEN** a write is unauthenticated, uses a different account, or conflicts with a newer revision
- **THEN** return 401, 403 or 409 respectively. Preserve existing data, stop automatic overwrites and offer a confirmed reload. On a temporary service failure, show Retry and retain the local edits in memory.
- **AND** reject malformed journey bodies with 400. Bound auth requests to 2,048 bytes and journey requests to 32,768 bytes. Refuse ordinary updates to completed runs or changes to active attempt identity.

#### Scenario: Compatibility

- **WHEN** a returning account holds an older case
- **THEN** resolve career, work or community from legacy, and student or missing case ID to legacy.student. Never assign legacy cases through new starters.
- **AND** offer a confirmed import of a previous local pre run under `sthir-discernment-lab-simulation-v1` only for an authenticated account with no saved revision.

## Implementation and verification notes

1. Build the responsive shell, hash navigation and account dialog. Use the existing logo and fonts from the Sthir project when available. Brand binaries are outside this text file.
2. Extract the JSON block as UTF-8. Separate private keys and solution values from displayed labels. Render the case and its six plan controls directly from the arrays. The reference release scores in the browser and validates run structure on the server. Treat scores as formative self-assessment. For independently verified reporting, add server-side answer validation and score recomputation as a separate change.
3. Apply the schema to an empty test database. On existing installations use migrations and preserve accounts. Serve the UI and API on the same origin. The reference build bundles static assets with the Worker using `node worker/build.mjs`.
4. Verify all 216 starter combinations. Test each case with correct facts from its own array, zero and three opened sources, changed and unchanged confidence, and an over-budget pilot. Confirm every result stays within its maximum.
5. Exercise two separate accounts, two tabs with conflicting revisions, a dropped save response, expired sessions, logout, an aborted retake and a completed retake. Confirm Downloads follows the selected attempt. Test keyboard navigation, narrow screens, zoom, long options and blocked embedded cookies.
6. Keep post-session and follow-up disabled. A future evaluation needs separately defined access, comparable forms, pairing rules and outcome measures. Recorded plans alone cannot establish that a student acted.

## Appendix A — Content pack and completed fixture

All indices refer to the stored order. `example` is synthetic. Use fresh IDs at runtime. The legacy object exists solely for previously saved cases.

```json
{
  "starters": [
    {
      "question": "Your class is planning a festival. What would you like to do?",
      "options": [
        [
          "creative",
          "Design the posters and tell the festival story"
        ],
        [
          "builder",
          "Build a game for visitors to try"
        ],
        [
          "helper",
          "Help new students feel welcome"
        ],
        [
          "research",
          "Find out which activities students want"
        ],
        [
          "founder",
          "Bring a team together and plan the day"
        ],
        [
          "",
          "I’m not sure yet"
        ]
      ]
    },
    {
      "question": "You have a free afternoon. Which project sounds fun?",
      "options": [
        [
          "research",
          "Test what helps a plant grow faster"
        ],
        [
          "helper",
          "Teach a friend something they find difficult"
        ],
        [
          "founder",
          "Run a little stall to raise money for a trip"
        ],
        [
          "creative",
          "Make a short film with friends"
        ],
        [
          "builder",
          "Turn spare parts into a working gadget"
        ],
        [
          "",
          "I’m not sure yet"
        ]
      ]
    },
    {
      "question": "At the end of a group project, what feels most rewarding?",
      "options": [
        [
          "founder",
          "Seeing the team pull off a plan I organised"
        ],
        [
          "builder",
          "Getting something I made to work"
        ],
        [
          "research",
          "Finding an answer that surprised me"
        ],
        [
          "creative",
          "Expressing an idea in a way people remember"
        ],
        [
          "helper",
          "Making someone’s day a little easier"
        ],
        [
          "",
          "I’m not sure yet"
        ]
      ]
    }
  ],
  "labStages": [
    {
      "name": "First instinct",
      "title": "Make a first call",
      "icon": "choice",
      "description": "You have a small amount of information. Choose which change you would try first and mark how sure you are."
    },
    {
      "name": "Evidence desk",
      "title": "Open the evidence desk",
      "icon": "frame",
      "description": "You have three research credits. Opening a source costs one. Pick which sources you want to read before making another decision."
    },
    {
      "name": "System map",
      "title": "Separate the facts. Trace the effects.",
      "icon": "layers",
      "description": "Classify the statements, then complete a chain of consequences for one proposed change."
    },
    {
      "name": "New information",
      "title": "Revisit your decision",
      "icon": "trail",
      "description": "A new finding has arrived. Make your decision again and show what you weighed."
    },
    {
      "name": "Pilot builder",
      "title": "Build a test you can actually run",
      "icon": "action",
      "description": "Plan one reversible test, pick a measure, and schedule who will act on the result."
    }
  ],
  "confidenceLabels": [
    "Very unsure",
    "Somewhat unsure",
    "Somewhat sure",
    "Very sure"
  ],
  "labDimensions": [
    {
      "name": "Evidence search",
      "max": 3,
      "dispositions": "Cultivate stillness · Practise discernment",
      "description": "One point each for examining direct records, affected people’s accounts, and practical constraints."
    },
    {
      "name": "Problem framing",
      "max": 3,
      "dispositions": "See with clarity",
      "description": "One point per statement correctly classified as observed or assumed."
    },
    {
      "name": "Systems thinking",
      "max": 2,
      "dispositions": "Expand perspective",
      "description": "One point for each link you correctly traced from a change to its likely consequence."
    },
    {
      "name": "Evidence-based choice",
      "max": 3,
      "dispositions": "Practise discernment · Choose consciously",
      "description": "One point each for choosing the option the new evidence supports, matching its rationale, and identifying evidence that could overturn it."
    },
    {
      "name": "Experiment design",
      "max": 3,
      "dispositions": "Act with courage",
      "description": "One point each for an evidence-aligned pilot within the time and site constraints, a relevant measure, and a concrete success threshold for that measure."
    },
    {
      "name": "Acting on a plan",
      "max": 3,
      "dispositions": "Own with commitment",
      "description": "One point each for naming an owner, setting a first action within the test window, and choosing a review rule for the pilot."
    }
  ],
  "correctByForm": {
    "pre": {
      "middle": "0",
      "end": "0",
      "decision": "2",
      "reason": "1",
      "recheck": "0"
    }
  },
  "studentCases": {
    "builder": {
      "name": "The robot that misses a turn",
      "brief": "Your robotics club built a robot that follows a black line. It finished 8 of 20 practice runs. Several students noticed it losing the line near a sunny window. You and a classmate have two hours this week and no money to spend.",
      "choices": [
        "Make the robot slower",
        "Rebuild the whole track",
        "Test a cardboard shade over the sensor"
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "A classmate’s suggestion",
          "source": "Group chat",
          "text": "“We’re going too fast. Let’s slow it down.”"
        },
        {
          "id": "records",
          "title": "Practice results",
          "source": "Records",
          "text": "Ten of the twelve failed runs ended at the sunny turn. Speed was the same on every run."
        },
        {
          "id": "voices",
          "title": "What students told us",
          "source": "Interviews",
          "text": "Three students saw the robot finish when a cloud passed. One noticed a loose wheel."
        },
        {
          "id": "comparison",
          "title": "A tip from another club",
          "source": "Club newsletter",
          "text": "A different club slowed its robot to make tight turns. Their track was indoors with no windows."
        },
        {
          "id": "operations",
          "title": "Time and supplies",
          "source": "Planning notes",
          "text": "You have spare cardboard and time for four runs. The track layout must stay the same for the competition."
        }
      ],
      "facts": [
        [
          "The robot finished eight practice runs.",
          "observed"
        ],
        [
          "Speed caused every failure.",
          "assumed"
        ],
        [
          "Students saw the robot lose the line near a window.",
          "observed"
        ]
      ],
      "chain": {
        "start": "Your team changes the whole track and slows the robot at the same time.",
        "middle": [
          "Two conditions change between tests.",
          "The sensor can no longer detect light.",
          "Only the speed changes."
        ],
        "end": [
          "It becomes harder to tell which change helped.",
          "You learn exactly what caused each failure.",
          "The robot will finish every run."
        ]
      },
      "update": "The robot failed at the sunny turn in 10 of 12 failed runs. Covering the window briefly helped. The competition track cannot be moved, and you can run four more tests.",
      "reasons": [
        "Slow robots always perform better.",
        "A removable shade tests the glare idea while keeping speed and track fixed.",
        "Rebuilding the track will fix the sensor."
      ],
      "recheck": [
        "The shaded robot still loses the line at the same turn.",
        "Another club wins with a slower robot.",
        "The team likes the shade."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Test a cardboard shade over the sensor · 75 min"
            ],
            [
              "reminder",
              "Make the robot slower · 20 min"
            ],
            [
              "dropin",
              "Rebuild the whole track · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count students who like the idea"
            ],
            [
              "target",
              "Count successful runs with the shade at the same speed in sunlight"
            ],
            [
              "team",
              "Count all practice runs"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "The robot finishes at least 3 of 4 shaded runs."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "If it still fails, check where it stops before changing anything else."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "creative": {
      "name": "The poster nobody can read",
      "brief": "You designed a poster for a student film night. Only 8 of 20 classmates could find the venue in ten seconds. Several said the picture grabbed their attention first. You and a classmate have two hours this week and no money to spend.",
      "choices": [
        "Use a brighter illustration",
        "Add a full list of film descriptions",
        "Give the venue its own bold line"
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "A classmate’s suggestion",
          "source": "Group chat",
          "text": "“The picture needs more colour. That will get people interested.”"
        },
        {
          "id": "records",
          "title": "Poster test scores",
          "source": "Records",
          "text": "Eleven of the twelve students who missed the venue could correctly name the film."
        },
        {
          "id": "voices",
          "title": "What students told us",
          "source": "Interviews",
          "text": "Three viewers looked for the venue beside the date. One mistook the tiny footer for sponsor credits."
        },
        {
          "id": "comparison",
          "title": "A tip from another club",
          "source": "Club newsletter",
          "text": "Another club got more likes after changing its poster colours. It didn’t test whether readers found the venue."
        },
        {
          "id": "operations",
          "title": "Time and supplies",
          "source": "Planning notes",
          "text": "You can edit the digital file and show it to four new classmates before the print deadline."
        }
      ],
      "facts": [
        [
          "Eight classmates found the venue in ten seconds.",
          "observed"
        ],
        [
          "A brighter picture would make the venue easier to find.",
          "assumed"
        ],
        [
          "Several students noticed the picture first.",
          "observed"
        ]
      ],
      "chain": {
        "start": "The team adds a paragraph about every film without increasing the poster size.",
        "middle": [
          "There is less space for each detail.",
          "The venue moves closer to campus.",
          "Every word gets larger."
        ],
        "end": [
          "The venue may be harder to spot quickly.",
          "Every reader will find the venue faster.",
          "The event gets a larger audience automatically."
        ]
      },
      "update": "Eleven of twelve students who missed the venue remembered the title. Most looked near the date, while the venue was in a small footer. You can make one edit and test it on four new readers.",
      "reasons": [
        "Brighter artwork guarantees attention to details.",
        "A bold venue beside the date tests whether readers can find it where they look.",
        "More film details will make the venue stand out."
      ],
      "recheck": [
        "Four new readers still struggle to find the bold venue.",
        "The original illustration gets compliments.",
        "A friend prefers a different film."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Give the venue its own bold line · 75 min"
            ],
            [
              "reminder",
              "Use a brighter illustration · 20 min"
            ],
            [
              "dropin",
              "Add a full list of film descriptions · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count students who like the idea"
            ],
            [
              "target",
              "Count new readers who find the venue within ten seconds"
            ],
            [
              "team",
              "Count all poster views"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 readers find the venue within ten seconds."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "If readers still miss it, ask where they looked before editing again."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "research": {
      "name": "The noisy study room",
      "brief": "Your science club is investigating a study room. Only 8 of 20 students finished a reading task in ten minutes. Several said conversations near the entrance made it hard to focus. You and a classmate have two hours this week and no money to spend.",
      "choices": [
        "Give everyone a shorter passage",
        "Change the room and the reading task together",
        "Compare seats near and far from the entrance"
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "A classmate’s suggestion",
          "source": "Group chat",
          "text": "“The passage is too long. We should cut it in half.”"
        },
        {
          "id": "records",
          "title": "Seating chart and times",
          "source": "Records",
          "text": "Nine of the twelve students who ran out of time were seated near the entrance."
        },
        {
          "id": "voices",
          "title": "What students told us",
          "source": "Interviews",
          "text": "Three students mentioned interruptions at the door. One said the vocabulary was unfamiliar."
        },
        {
          "id": "comparison",
          "title": "A tip from another club",
          "source": "Club newsletter",
          "text": "Another club uses shorter reading tasks for younger students. It has no data about room noise."
        },
        {
          "id": "operations",
          "title": "Time and supplies",
          "source": "Planning notes",
          "text": "Four classmates can each try two similar passages. You can switch which seating area they try first."
        }
      ],
      "facts": [
        [
          "Eight students finished in ten minutes.",
          "observed"
        ],
        [
          "Noise was the only reason students ran out of time.",
          "assumed"
        ],
        [
          "Students reported conversations near the entrance.",
          "observed"
        ]
      ],
      "chain": {
        "start": "You switch both the room and the passage for the next test.",
        "middle": [
          "The surroundings and reading difficulty may both change.",
          "Only the surroundings change.",
          "Every reader now has the same reading speed."
        ],
        "end": [
          "You cannot tell which change affected reading time.",
          "The result isolates the effect of noise.",
          "Every reader finishes on time."
        ]
      },
      "update": "Nine of twelve unfinished tasks came from seats near the door. Four students can each read two comparable passages. You can alternate which seats and passages they try first.",
      "reasons": [
        "Shorter texts prove that noise is a problem.",
        "Comparing each student in both seats helps test the role of location.",
        "Changing two things makes the cause easier to identify."
      ],
      "recheck": [
        "The same students read just as quickly near the entrance.",
        "A friend enjoys the quiet seats.",
        "Another group uses short passages."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Compare seats near and far from the entrance · 75 min"
            ],
            [
              "reminder",
              "Give everyone a shorter passage · 20 min"
            ],
            [
              "dropin",
              "Change the room and the reading task together · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count students who like the idea"
            ],
            [
              "target",
              "Compare each reader’s time in both seats at similar comprehension"
            ],
            [
              "team",
              "Count seats in the room"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 read faster away from the door with similar comprehension."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "If the times are mixed, check passage order and comprehension before drawing conclusions."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "founder": {
      "name": "The student pop-up shop",
      "brief": "Your student team sells handmade bookmarks to fund a trip. Only 8 of 20 students who placed orders collected them. Several say pickup clashes with class. You and a classmate have two hours this week and no money to spend.",
      "choices": [
        "Advertise the bookmarks again",
        "Make a second batch of bookmarks",
        "Offer four reserved pickups during lunch"
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "A classmate’s suggestion",
          "source": "Group chat",
          "text": "“We should post more photos. People will remember their orders.”"
        },
        {
          "id": "records",
          "title": "Order and pickup times",
          "source": "Records",
          "text": "Nine of the twelve missed orders were assigned pickup times during lessons."
        },
        {
          "id": "voices",
          "title": "What students told us",
          "source": "Interviews",
          "text": "Three buyers wanted to come at lunch. One had forgotten about the order."
        },
        {
          "id": "comparison",
          "title": "A tip from another club",
          "source": "Club newsletter",
          "text": "Another shop sold more after posting photos. It did not track how many orders were collected."
        },
        {
          "id": "operations",
          "title": "Time and supplies",
          "source": "Planning notes",
          "text": "You have all twelve uncollected orders. One teammate can manage four pickups at lunch."
        }
      ],
      "facts": [
        [
          "Eight orders were collected.",
          "observed"
        ],
        [
          "More advertising would solve the pickup problem.",
          "assumed"
        ],
        [
          "Some students reported class clashes.",
          "observed"
        ]
      ],
      "chain": {
        "start": "You make a second batch before collecting the outstanding orders.",
        "middle": [
          "More bookmarks need to be stored.",
          "All missed pickups are automatically rescheduled.",
          "The class timetable changes."
        ],
        "end": [
          "You may have less room to organise existing orders.",
          "Every order is collected at lunch.",
          "The original timing clash disappears."
        ]
      },
      "update": "Nine missed pickups clashed with lessons. Seven buyers confirmed they could come at lunch. There is space for four lunch pickups and enough stock for every existing order.",
      "reasons": [
        "More stock guarantees more pickups.",
        "A lunch trial tests the reported time clash within the team’s capacity.",
        "Advertising changes the class timetable."
      ],
      "recheck": [
        "Buyers confirm lunch works but still miss their reserved pickups.",
        "The photos get likes.",
        "The team enjoys making bookmarks."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Offer four reserved pickups during lunch · 75 min"
            ],
            [
              "reminder",
              "Advertise the bookmarks again · 20 min"
            ],
            [
              "dropin",
              "Make a second batch of bookmarks · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count students who like the idea"
            ],
            [
              "target",
              "Count completed pickups among the four invited buyers"
            ],
            [
              "team",
              "Count new orders placed"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 invited buyers collect their bookmarks."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "Ask anyone who missed lunch what got in the way before adding slots."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "helper": {
      "name": "The student garden team",
      "brief": "Your student volunteer group looks after a garden for a local community kitchen. Only 8 of 20 beds were watered on schedule. Several helpers couldn’t find their beds. The group leader wants more volunteers. You and a classmate have two hours this week and no budget.",
      "choices": [
        "Recruit more helpers.",
        "Ask all helpers to water the whole garden.",
        "Match the bed labels to the assignment list."
      ],
      "evidence": [
        {
          "id": "records",
          "title": "Watering log",
          "source": "Records",
          "text": "Nine of twelve missed beds have numbers on the list but only plant names on their signs."
        },
        {
          "id": "comparison",
          "title": "Another garden’s flyer",
          "source": "Example",
          "text": "A nearby garden is recruiting volunteers. The flyer says nothing about watering rates."
        },
        {
          "id": "voices",
          "title": "Helper interviews",
          "source": "Interviews",
          "text": "Three helpers came on time but could not match the bed numbers to their signs. One forgot their shift."
        },
        {
          "id": "memo",
          "title": "Organizer’s message",
          "source": "Group chat",
          "text": "“With more hands, we could keep up.”"
        },
        {
          "id": "operations",
          "title": "Supply list",
          "source": "Materials",
          "text": "There are four spare waterproof labels and a marker. Four beds can be relabelled this week."
        }
      ],
      "facts": [
        [
          "Eight beds were watered on schedule.",
          "observed"
        ],
        [
          "Recruiting helpers would fix most missed watering.",
          "assumed"
        ],
        [
          "Several helpers reported trouble finding beds.",
          "observed"
        ]
      ],
      "chain": {
        "start": "Everyone is asked to water every bed without coordinating.",
        "middle": [
          "Several people may visit the same bed.",
          "Labels become easier to read.",
          "Each person automatically has a unique task."
        ],
        "end": [
          "Some beds may get too much water while others stay dry.",
          "The whole garden gets exactly enough water.",
          "The signs now match the list."
        ]
      },
      "update": "Nine missed beds have names on the signs and numbers on the list. Helpers for eight of those beds were present. You have four spare labels for a trial.",
      "reasons": [
        "More volunteers are always helpful.",
        "Matching signs to the list addresses the confusion with supplies already available.",
        "Shared responsibility guarantees coverage."
      ],
      "recheck": [
        "Helpers find the relabelled beds but watering still gets missed.",
        "The organizer wants a larger team.",
        "Visitors like the signs."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Relabel four missed beds · 75 min"
            ],
            [
              "reminder",
              "Recruit more helpers · 20 min"
            ],
            [
              "dropin",
              "Organize whole-garden watering rounds · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count compliments on the signs"
            ],
            [
              "target",
              "Count relabelled beds watered on schedule"
            ],
            [
              "team",
              "Count all volunteers present"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 relabelled beds are watered on time."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "Check why any relabelled bed was missed before expanding."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "exploring": {
      "name": "The student repair café",
      "caption": "A campus service is losing visitors between sign-up and arrival.",
      "brief": "You’re trying out a student club that helps people fix everyday objects. Twenty people booked a repair last week, but only eight came. Some students who travel home by bus say the session ends too early. The organizer wants more reminders. You and a classmate have two hours this week and no budget.",
      "choices": [
        "Send an extra reminder to people who book.",
        "Offer a later drop-in window.",
        "Offer a few short, reserved slots near closing."
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "Organizer’s message",
          "source": "Internal note",
          "text": "The organizer thinks reminders would fix the problem. They have not looked at the attendance records."
        },
        {
          "id": "records",
          "title": "Booking and arrival sheet",
          "source": "Records · last session",
          "text": "Of 20 bookings, 8 people arrived. Of the 12 who missed the session, 7 had requested a time in the final half-hour."
        },
        {
          "id": "comparison",
          "title": "Another club’s checklist",
          "source": "External example",
          "text": "A film club recommends sending a reminder the day before an event. The checklist gives no attendance data."
        },
        {
          "id": "voices",
          "title": "Calls with missed visitors",
          "source": "Interviews · 4 people",
          "text": "Three remembered their bookings but said they could only come near closing. One said they forgot. Four calls may not represent everyone."
        },
        {
          "id": "operations",
          "title": "Volunteer shift notes",
          "source": "Operations log",
          "text": "One of the two volunteers leaves at closing. With one person doing intake, processing more than four arrivals per half-hour creates a queue."
        }
      ],
      "facts": [
        [
          "Eight people attended out of twenty who booked last week.",
          "observed"
        ],
        [
          "An extra reminder would bring most missed visitors back.",
          "assumed"
        ],
        [
          "Some commuters said the session ends too early.",
          "observed"
        ]
      ],
      "chain": {
        "start": "A later drop-in window opens after one volunteer has left.",
        "middle": [
          "Fewer staff can process arrivals.",
          "Every visitor remembers their booking.",
          "The total number of bookings falls."
        ],
        "end": [
          "Waiting may increase if arrivals cluster.",
          "Everyone is seen more quickly.",
          "The change guarantees more completed repairs."
        ]
      },
      "update": "The café already sent a reminder last week. Nine of the twelve people who missed the session confirmed they saw it. Seven can come in the final half-hour if they have a guaranteed slot. The building closes at the usual time, and one volunteer can handle four reserved check-ins.",
      "reasons": [
        "Reminders worked at another club, so they should take priority here.",
        "Reserved slots address a reported access barrier within the café’s capacity.",
        "A later drop-in window would reach everybody who missed the session."
      ],
      "recheck": [
        "People with a reserved slot still miss their visit, and interviews point to a different barrier.",
        "The organizer continues to prefer reminders.",
        "Most people say they like the idea of a reserved slot."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Offer four reserved repair check-ins near closing · 75 min"
            ],
            [
              "reminder",
              "Send an additional reminder to all bookings · 20 min"
            ],
            [
              "dropin",
              "Extend drop-in an hour past building close · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count how many people say they like the idea"
            ],
            [
              "target",
              "Count completed check-ins among the four invited visitors who previously missed a booking"
            ],
            [
              "team",
              "Count total check-ins across the whole session"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 invited visitors complete a check-in within the slot window."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "Pause new reservations if check-ins exceed the four-slot staffing plan."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    }
  },
  "legacy": {
    "student": {
      "name": "The campus repair café",
      "caption": "A campus service is losing visitors between sign-up and arrival.",
      "brief": "You and a teammate help run a campus repair café. Twenty people booked last week, and eight came. Some commuter students say the session ends too early. The organizer wants to send more reminders. You have one week, two staff-hours, and no budget to test a change.",
      "choices": [
        "Send an extra reminder to people who book.",
        "Offer a later drop-in window.",
        "Offer a few short, reserved slots near closing."
      ],
      "evidence": [
        {
          "id": "memo",
          "title": "Organizer’s message",
          "source": "Internal note",
          "text": "The organizer thinks reminders would fix the problem. They have not looked at the attendance records."
        },
        {
          "id": "records",
          "title": "Booking and arrival sheet",
          "source": "Records · last session",
          "text": "Of 20 bookings, 8 people arrived. Of the 12 who missed the session, 7 had requested a time in the final half-hour."
        },
        {
          "id": "comparison",
          "title": "Another club’s checklist",
          "source": "External example",
          "text": "A film club recommends sending a reminder the day before an event. The checklist gives no attendance data."
        },
        {
          "id": "voices",
          "title": "Calls with missed visitors",
          "source": "Interviews · 4 people",
          "text": "Three remembered their bookings but said they could only come near closing. One said they forgot. Four calls may not represent everyone."
        },
        {
          "id": "operations",
          "title": "Volunteer shift notes",
          "source": "Operations log",
          "text": "One of the two volunteers leaves at closing. With one person doing intake, processing more than four arrivals per half-hour creates a queue."
        }
      ],
      "facts": [
        [
          "Eight people attended out of twenty who booked last week.",
          "observed"
        ],
        [
          "An extra reminder would bring most missed visitors back.",
          "assumed"
        ],
        [
          "Some commuters said the session ends too early.",
          "observed"
        ]
      ],
      "chain": {
        "start": "A later drop-in window opens after one volunteer has left.",
        "middle": [
          "Fewer staff can process arrivals.",
          "Every visitor remembers their booking.",
          "The total number of bookings falls."
        ],
        "end": [
          "Waiting may increase if arrivals cluster.",
          "Everyone is seen more quickly.",
          "The change guarantees more completed repairs."
        ]
      },
      "update": "The café already sent a reminder last week. Nine of the twelve people who missed the session confirmed they saw it. Seven can come in the final half-hour if they have a guaranteed slot. The building closes at the usual time, and one volunteer can handle four reserved check-ins.",
      "reasons": [
        "Reminders worked at another club, so they should take priority here.",
        "Reserved slots address a reported access barrier within the café’s capacity.",
        "A later drop-in window would reach everybody who missed the session."
      ],
      "recheck": [
        "People with a reserved slot still miss their visit, and interviews point to a different barrier.",
        "The organizer continues to prefer reminders.",
        "Most people say they like the idea of a reserved slot."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Offer four reserved repair check-ins near closing · 75 min"
            ],
            [
              "reminder",
              "Send an additional reminder to all bookings · 20 min"
            ],
            [
              "dropin",
              "Extend drop-in an hour past building close · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count how many people say they like the idea"
            ],
            [
              "target",
              "Count completed check-ins among the four invited visitors who previously missed a booking"
            ],
            [
              "team",
              "Count total check-ins across the whole session"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 invited visitors complete a check-in within the slot window."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "Pause new reservations if check-ins exceed the four-slot staffing plan."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "career": {
      "name": "The mock interview mix-up",
      "brief": "You help a careers group run practice interviews. Only 8 of 20 applicants joined last week. Several say they didn’t know which video link to use. Your teammate wants to shorten the interviews. You have two staff-hours and no budget to try one change this week.",
      "choices": [
        "Cut each interview from 20 to 10 minutes.",
        "Invite everyone to one shared call.",
        "Send each candidate one clearly labelled interview link."
      ],
      "evidence": [
        {
          "id": "voices",
          "title": "Candidate messages",
          "source": "Interviews",
          "text": "Three of four people who missed their interview said they tried both links. One had a shift change."
        },
        {
          "id": "memo",
          "title": "Organizer’s suggestion",
          "source": "Team chat",
          "text": "“Ten minutes is easier to fit in. I’m sure shorter interviews would help.”"
        },
        {
          "id": "records",
          "title": "Video room history",
          "source": "Join logs",
          "text": "Seven of the twelve absent candidates entered an old practice room at their scheduled time."
        },
        {
          "id": "operations",
          "title": "Host availability",
          "source": "Schedule",
          "text": "There is one host. They can run four private practice interviews during the test window."
        },
        {
          "id": "comparison",
          "title": "Recruiter tips",
          "source": "Blog",
          "text": "A recruiter likes quick calls. The post gives no data on missed interviews."
        }
      ],
      "facts": [
        [
          "Eight candidates joined last week.",
          "observed"
        ],
        [
          "Shorter interviews would improve attendance.",
          "assumed"
        ],
        [
          "Several applicants reported confusion about the link.",
          "observed"
        ]
      ],
      "chain": {
        "start": "All candidates join the same call at the same time.",
        "middle": [
          "One host has to manage several arrivals at once.",
          "Everyone gets a private interview immediately.",
          "Candidates stop needing feedback."
        ],
        "end": [
          "Some may have to wait for a private conversation.",
          "Each person gets more time with the host.",
          "Every interview finishes early."
        ]
      },
      "update": "Seven absent candidates entered an old room on time. Their invitations included two links. You can edit four invitations this week. Each interview must stay private and last 20 minutes.",
      "reasons": [
        "Short calls are popular with recruiters.",
        "A single link addresses the mix-up and preserves interview time and privacy.",
        "A shared call would eliminate waiting."
      ],
      "recheck": [
        "People use the correct link but still cannot join the interview.",
        "A recruiter prefers short calls.",
        "Candidates say the new invitation looks tidy."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Send four corrected invitations · 75 min"
            ],
            [
              "reminder",
              "Cut interview length in half · 20 min"
            ],
            [
              "dropin",
              "Run a shared group call · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count positive comments on the invitation"
            ],
            [
              "target",
              "Count the four invitees who join the right room on time"
            ],
            [
              "team",
              "Count all invitations sent"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 join the correct room on time."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "If anyone lands in the wrong room, check their invitation before expanding."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "work": {
      "name": "The missing handoff",
      "brief": "You’re coordinating a small project. Only 8 of 20 client requests reached the right teammate on time. Several teammates say ownership is unclear. Your manager wants a longer morning meeting. You have two staff-hours and no budget to test a change this week.",
      "choices": [
        "Extend the morning meeting.",
        "Send every request to the whole team.",
        "Assign each request to one named person."
      ],
      "evidence": [
        {
          "id": "operations",
          "title": "Team capacity",
          "source": "Work plan",
          "text": "Four new requests arrive before Friday. The on-call teammate has time to confirm ownership on each."
        },
        {
          "id": "comparison",
          "title": "Management newsletter",
          "source": "Opinion",
          "text": "An agency owner recommends daily meetings. Their team handles long projects instead of client requests."
        },
        {
          "id": "memo",
          "title": "Manager’s note",
          "source": "Team chat",
          "text": "“I think we’d solve this with another half hour each morning.”"
        },
        {
          "id": "voices",
          "title": "Teammate interviews",
          "source": "Interviews",
          "text": "Three teammates describe waiting for someone else to take a request. One was out sick."
        },
        {
          "id": "records",
          "title": "Request history",
          "source": "Audit log",
          "text": "Nine of the twelve late requests had a blank owner field when they arrived."
        }
      ],
      "facts": [
        [
          "Eight requests reached the right person on time.",
          "observed"
        ],
        [
          "Longer meetings would eliminate delays.",
          "assumed"
        ],
        [
          "Teammates reported unclear ownership.",
          "observed"
        ]
      ],
      "chain": {
        "start": "Every request goes to the whole team without an assigned owner.",
        "middle": [
          "Several people may assume someone else will act.",
          "Everyone immediately knows who owns it.",
          "The client has fewer requests."
        ],
        "end": [
          "An urgent request could sit unanswered.",
          "The deadline automatically moves.",
          "Workload becomes evenly distributed."
        ]
      },
      "update": "Nine of twelve late requests started without an owner. Eight of those were discussed in the morning meeting. Four new requests arrive this week, and the on-call teammate can assign each one.",
      "reasons": [
        "The manager has run this team for years.",
        "Explicit ownership addresses a repeated gap even when a request was discussed.",
        "Sending every request to everyone guarantees a response."
      ],
      "recheck": [
        "Named owners confirm receipt, yet requests are still late.",
        "A teammate likes morning meetings.",
        "The new owner field is easy to find."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Assign owners on four new requests · 75 min"
            ],
            [
              "reminder",
              "Extend the morning meeting · 20 min"
            ],
            [
              "dropin",
              "Brief everyone on all four requests · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count teammates who like the process"
            ],
            [
              "target",
              "Count the four requests accepted by the right person on time"
            ],
            [
              "team",
              "Count all team messages"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 requests are accepted on time."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "If a request is late, trace its handoff before expanding the test."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    },
    "community": {
      "name": "The community garden",
      "brief": "You help coordinate a neighborhood garden. Only 8 of 20 beds were watered on schedule. Several helpers say they couldn’t find their assigned beds. The organizer wants more volunteers. You have two staff-hours and no budget to test one change this week.",
      "choices": [
        "Recruit more helpers.",
        "Ask all helpers to water the whole garden.",
        "Match the bed labels to the assignment list."
      ],
      "evidence": [
        {
          "id": "records",
          "title": "Watering log",
          "source": "Records",
          "text": "Nine of twelve missed beds have numbers on the list but only plant names on their signs."
        },
        {
          "id": "comparison",
          "title": "Another garden’s flyer",
          "source": "Example",
          "text": "A nearby garden is recruiting volunteers. The flyer says nothing about watering rates."
        },
        {
          "id": "voices",
          "title": "Helper interviews",
          "source": "Interviews",
          "text": "Three helpers came on time but could not match the bed numbers to their signs. One forgot their shift."
        },
        {
          "id": "memo",
          "title": "Organizer’s message",
          "source": "Group chat",
          "text": "“With more hands, we could keep up.”"
        },
        {
          "id": "operations",
          "title": "Supply list",
          "source": "Materials",
          "text": "There are four spare waterproof labels and a marker. Four beds can be relabelled this week."
        }
      ],
      "facts": [
        [
          "Eight beds were watered on schedule.",
          "observed"
        ],
        [
          "Recruiting helpers would fix most missed watering.",
          "assumed"
        ],
        [
          "Several helpers reported trouble finding beds.",
          "observed"
        ]
      ],
      "chain": {
        "start": "Everyone is asked to water every bed without coordinating.",
        "middle": [
          "Several people may visit the same bed.",
          "Labels become easier to read.",
          "Each person automatically has a unique task."
        ],
        "end": [
          "Some beds may get too much water while others stay dry.",
          "The whole garden gets exactly enough water.",
          "The signs now match the list."
        ]
      },
      "update": "Nine missed beds have names on the signs and numbers on the list. Helpers for eight of those beds were present. You have four spare labels for a trial.",
      "reasons": [
        "More volunteers are always helpful.",
        "Matching signs to the list addresses the confusion with supplies already available.",
        "Shared responsibility guarantees coverage."
      ],
      "recheck": [
        "Helpers find the relabelled beds but watering still gets missed.",
        "The organizer wants a larger team.",
        "Visitors like the signs."
      ],
      "planOptions": {
        "pilot": {
          "label": "Experiment",
          "options": [
            [
              "slot",
              "Relabel four missed beds · 75 min"
            ],
            [
              "reminder",
              "Recruit more helpers · 20 min"
            ],
            [
              "dropin",
              "Organize whole-garden watering rounds · 110 min"
            ]
          ]
        },
        "measure": {
          "label": "Measure",
          "options": [
            [
              "popularity",
              "Count compliments on the signs"
            ],
            [
              "target",
              "Count relabelled beds watered on schedule"
            ],
            [
              "team",
              "Count all volunteers present"
            ]
          ]
        },
        "threshold": {
          "label": "Success rule",
          "options": [
            [
              "impression",
              "Any improvement is enough."
            ],
            [
              "quantified",
              "At least 3 of 4 relabelled beds are watered on time."
            ],
            [
              "comments",
              "Two people say it went well."
            ]
          ]
        },
        "owner": {
          "label": "Who sets up the first step?",
          "options": [
            [
              "group",
              "Anyone who has time · 0 min"
            ],
            [
              "personal",
              "I will arrange the test · 15 min"
            ],
            [
              "teammate",
              "My teammate will arrange the test · 15 min"
            ]
          ]
        },
        "when": {
          "label": "When will they start?",
          "options": [
            [
              "tomorrow",
              "By tomorrow, before the pilot"
            ],
            [
              "next",
              "At the next monthly meeting"
            ],
            [
              "later",
              "Whenever the team has a quiet day"
            ]
          ]
        },
        "review": {
          "label": "How will you review it? · 15 min",
          "options": [
            [
              "feeling",
              "Repeat the pilot if it feels successful."
            ],
            [
              "capacity",
              "Check why any relabelled bed was missed before expanding."
            ],
            [
              "expand",
              "Expand immediately if anyone asks."
            ]
          ]
        }
      }
    }
  },
  "example": {
    "caseId": "builder",
    "attemptId": "8f5089ad-4c35-4784-94fe-72fa45beadc9",
    "stage": 5,
    "revision": "student-v1",
    "opened": [
      "records",
      "voices",
      "operations"
    ],
    "first": {
      "decision": "0",
      "confidence": "1"
    },
    "framing": {
      "fact0": "observed",
      "fact1": "assumed",
      "fact2": "observed",
      "middle": "0",
      "end": "0"
    },
    "update": {
      "decision": "2",
      "reason": "1",
      "recheck": "0",
      "confidence": "2"
    },
    "plan": {
      "pilot": "slot",
      "owner": "personal",
      "measure": "target",
      "when": "tomorrow",
      "threshold": "quantified",
      "review": "capacity",
      "personal": ""
    },
    "personal": "",
    "completed": "2026-12-19T10:00:00.000Z"
  }
}
```

## Appendix B — Initial database schema

```sql
CREATE TABLE assessment_progress (
  participant_id TEXT PRIMARY KEY NOT NULL,
  journey TEXT NOT NULL,
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sthir_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sthir_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES sthir_accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sthir_sessions_expiry ON sthir_sessions (expires_at);
--> statement-breakpoint
CREATE TABLE sthir_auth_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sthir_auth_limits_expiry ON sthir_auth_limits (expires_at);
```
