# Project Report: Portfolio Website using ReactJS, ThreeJS, GSAP, Figma, and NodeJS deployed on Vercel.
![ThreeJS](./src/assets/tjs.png)
### Updating the site
Open [`/admin/`](https://threejs-black.vercel.app/admin/) (or "Edit site" in the footer), sign in, edit, and press **Publish**. Each publish is a commit to `main`, which Vercel deploys in a minute or two. To undo one, revert its commit. All the text is in `src/content/portfolio.json`, so it can be edited by hand too.

**One-time setup.** Add three secrets under *Settings > Secrets and variables > Actions*:

| Secret | What it is |
| --- | --- |
| `PORTAL_PASSWORD` | The portal's password: 12+ characters, long and random |
| `PORTAL_GITHUB_TOKEN` | A [fine-grained token](https://github.com/settings/personal-access-tokens/new) for this repository only, with *Contents: Read and write* |
| `RESEND_API_KEY` | Optional, for the contact form (below) |
| `VERCEL_TOKEN` | A [Vercel token](https://vercel.com/account/tokens), used only to copy the others to Vercel |

Then run *Actions > Sync portal secrets > Run workflow*. It copies them to Vercel and redeploys. Run it again whenever a secret changes; changing the password signs everyone out. `VERCEL_TOKEN` can be deleted between runs.

Without a Vercel token, add `PORTAL_PASSWORD` and `PORTAL_GITHUB_TOKEN` by hand as Production environment variables in Vercel and redeploy.

### Contact form
Messages are sent by `api/contact.js` through [Resend](https://resend.com). It needs one key:

1. Sign up at Resend **with the email address shown on the site**. Until you verify a domain there, Resend only delivers to the address you signed up with.
2. Create a key under *API Keys* with *Sending access*.
3. Add it to Vercel as the environment variable `RESEND_API_KEY` and redeploy, or add it as a repository secret and run *Sync portal secrets*.

Until the key is there, the form opens the visitor's own mail app with the message filled in. Optional variables: `CONTACT_TO` (deliver somewhere else) and `CONTACT_FROM` (a sender on your verified domain).

### 1. Introduction: 
The purpose of this project was to create a visually appealing and interactive portfolio website using cutting-edge technologies such as ReactJS, ThreeJS, GSAP, and Figma for design, along with NodeJS for server-side functionality. The website was successfully deployed on Vercel to make it accessible to a broad audience, prospective employers- or anyone with the link.
### 2. Project Overview: 
This portfolio website, titled "Utkarsh | Developer” showcases the work and achievements of Utkarsh as a web developer. The website is designed to be immersive and engaging for visitors, providing a seamless user experience while navigating various sections.
### 3. Technologies Used:
**ReactJS:** ReactJS was used as the frontend framework to build the entire user interface and handle dynamic content rendering.
**ThreeJS:** ThreeJS was employed for creating 3D graphics, animations, and interactive visual elements to enhance the user experience.
**GSAP:** GSAP is used for smooth and eye-catching animations throughout the website, adding a touch of elegance and interactivity.
**Figma:** Figma played a vital role in the design phase, enabling the creation of wireframes and mockups that served as a blueprint for the website's appearance and layout.
**NodeJS:** NodeJS was utilized for server-side scripting, handling contact form submissions, and other server-related tasks.
**Vercel:** Vercel, a popular platform for deploying web applications, was chosen for hosting the website and making it publicly accessible.


### 4. Sections and Navlinks: The single-page portfolio website consists of the following sections and corresponding Navlinks:
**About:** Provides a brief introduction to Utkarsh Choudhary, highlighting his background, skills, and professional interests.
**Work:** Showcases a selection of Utkarsh's previous work projects, accompanied by detailed descriptions and interactive visuals.
**Contact:** An interactive contact form allowing visitors to contact Utkarsh directly for inquiries or collaboration opportunities.
**Footer:** A full-height closing screen with a short introduction, every contact on its own row, the last update and the credits.
**Resume**: Clicking on this Navlink opens Utkarsh's CV (`public/resume.pdf`)

### 5. Design and Development Process: The project followed an agile development approach with iterative cycles. The steps undertaken during the project were as follows:
**Planning and Design:** The project's scope and design were outlined, and wireframes and mockups were created using Figma to visualize the website's structure and appearance.
**Frontend Development:** 
The ReactJS framework was used to create the website's frontend, implementing the design and integrating GSAP for animations and ThreeJS for 3D elements.
**Backend Development:** I used Vercel which provides free BaaS or Backend as a service to deploy this application.
**Testing and Bug Fixing:** Extensive testing and modifications were performed to identify and resolve website functionality and appearance issues.
**Deployment:** The website was deployed on Vercel, ensuring it was accessible to a global audience.

### 6. Challenges and Solutions:
**Learning Curve:** Integrating ThreeJS and GSAP was challenging due to the learning curve associated with these technologies. Extensive documentation and online resources were used to overcome this challenge.
**Responsive Design:** Ensuring the website's responsiveness across different devices and screen sizes required careful planning and testing during development.
**Deployment Configuration:** Configuring the deployment settings on Vercel was initially daunting, but the Vercel documentation provided clear guidelines for a successful deployment.
### 7.Conclusion:
The Portfolio website successfully achieved its goals of showcasing a visually stunning and interactive experience, highlighting the web developer's skills and previous projects. The combination of ReactJS, ThreeJS, GSAP, and NodeJS allowed for a seamless and engaging user experience, while Figma served as an essential tool for designing the website. Deployment on Vercel made the website publicly accessible, enabling Utkarsh to reach a broader audience with their work and skills.

Website Link: https://threejs-black.vercel.app/
This is the GitHub link to the project: https://github.com/UDogg/threejs .
  


## Motion and clips

- All animation is GSAP (`src/lib/gsap.js` registers the plugins). The 3D machine in `src/components/Machine.jsx` reads its pose from `src/lib/rig.js`, which the scroll timelines in `src/App.jsx` write.
- Kept from the first version: the technology balls, stars, droplets, cursor trail, typing line, tilting cards, the GitHub conveyor and the turning planet, all rebuilt on GSAP and one 3D scene.
- Animations are set up inside `gsap.matchMedia`, so visitors who ask for reduced motion get a still page.
- A project with a **Clip** appears in the big sideways reel; one without it goes in the list below. Clips are silent MP4s (3 MB at most) and can be uploaded in the portal. Those in `public/media` are recordings of the projects running.
- The hero computer can be used: click it or press the button, and the camera flies into its screen (`Computer.jsx`). `help` lists the commands. `meme` is not on the list.
- The ring beside *Work* is a small Raft simulation (`src/lib/raft.js`). Click a server to break or fix it.
- *Places* (`Places.jsx`, `Globe.jsx`) is a globe with its own scene and state. Its pins are edited in the portal.
- DistKV, SiegeSeal and MemAnalyzer have pages of their own at `/projects/<name>/`, written by hand in `projects/` with scripts and styles in `src/story/`. `src/lib/stories.js` links them from the site.
- The *Test bench* runs on `src/lib/physics.js`, a small XPBD engine in real units; its forces agree with hand-calculated statics for a truss to about 1%. The four scenes are in `src/lib/scenes.js`, and `src/lib/services.js` reads arrows, Mermaid and docker-compose files. "Copy link" puts a design in `?bench=`.
- `/opening/` is a film of a minute and three quarters, drawn live (`src/opening/`). Its models are made by the scripts in `art/`: `parts.py` cuts the gears, towers and arches in CadQuery, `chart.py` lays out the map, `world.py` assembles and bakes each city in Blender (`pip install bpy`), and `pack.mjs` compresses the result into `public/models/opening/`. Each part carries the way it moves with it. "Look around" can take the cities apart, and "Blueprint" traces their edges (`src/opening/blueprint.js`). The music is Johann Strauss II's "The Blue Danube": `art/score.py` arranges it, adds the quiet sounds of the gears and the umbrella (`GEARS, UMBRELLA` sets how loud), has it played by the MuseScore General sound font and mixes it into `public/media/opening-score.mp3`. Bars of the music and cities of the film line up (`PHRASE` in `src/opening/main.js`), and parts of a city land on its quavers, where the drums are, so run `art/score.py` again after changing a city or the timing.
- `/three-body/` runs on `src/lib/threebody.js`, an adaptive Dormand-Prince solver. The map of outcomes in `public/media/three-body-map.png` comes from `art/map.mjs` and `art/map.py`; closer looks are worked out in the visitor's browser. The solid regions of that map come out the same with a solver 10,000 times stricter; the speckled ones do not, because the problem is chaotic there.
- The hidden jokes and their hints are in `src/lib/eggs.js`.
- The loading page names what is really still downloading (`src/components/Preloader.jsx`).
- The 3D models are compressed copies; their licences are in `public/models/LICENSES.txt`.
