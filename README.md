# ProctorX – AI-Based Online Examination Proctoring System

An AI-assisted online examination platform that combines secure examination management, browser-based monitoring, computer vision, and centralized violation tracking.

## Overview

ProctorX is a full-stack web application developed to make online examinations more organized and secure.

The platform provides separate interfaces for candidates and administrators. Candidates can attend timed examinations in a monitored browser environment, while administrators can create examinations, manage questions, register candidates, monitor attempts, and review recorded proctoring incidents.

The system uses MediaPipe BlazeFace for browser-side face detection and records selected suspicious browser and webcam events for administrative review.

## Key Features

### Candidate Module
- Candidate authentication and protected sessions.
- Candidate dashboard with available examinations.
- Examination instructions and pre-exam system checks.
- Webcam permission and camera verification.
- Timed examinations with fullscreen mode.
- Automatic answer saving.
- Examination submission and result generation.
- Examination history and incident reports.

### AI-Based Proctoring
- Real-time face presence monitoring.
- Multiple-face detection.
- Webcam-based monitoring using MediaPipe BlazeFace.
- Fullscreen exit detection.
- Tab and window switching detection.
- Copy, paste, cut and right-click event monitoring.
- Selected developer-tool shortcut detection.
- Timestamp-based violation recording.
- Webcam snapshots associated with selected incidents.
- Candidate explanations for recorded violations.

### Administrator Module
- Administrator authentication.
- Create, edit, activate and deactivate examinations.
- Question creation and management.
- Configure positive and negative marking.
- Candidate registration and management.
- Monitor examination attempts.
- Review proctoring violations and evidence.
- View candidate explanations and examination results.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Next.js |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js Route Handlers |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Computer Vision | MediaPipe Tasks Vision (BlazeFace) |
| Database Driver | pg |
| Package Manager | NPM |

## System Architecture

ProctorX follows a full-stack architecture in which the frontend, backend APIs, authentication and database access are integrated into a single Next.js application.

The main architecture consists of:

1. **Presentation Layer:** React and Next.js provide candidate and administrator interfaces.
2. **Proctoring Layer:** MediaPipe BlazeFace performs client-side face detection using the webcam.
3. **Application Layer:** Next.js API route handlers manage authentication, examinations, results and violation processing.
4. **Database Layer:** Drizzle ORM connects the application to PostgreSQL.
5. **Monitoring Layer:** Recorded incidents, timestamps, snapshots and candidate explanations are available for administrative review.

## Examination Workflow

1. Candidate logs into the platform.
2. Candidate selects an active examination.
3. Examination instructions are displayed.
4. Webcam permission and pre-exam checks are completed.
5. The examination begins in fullscreen mode.
6. Face monitoring and selected browser events are monitored.
7. Detected violations are recorded.
8. Candidate answers are automatically saved.
9. Examination is submitted and evaluated.
10. Administrators review examination attempts and recorded incidents.

## Installation and Setup

### Prerequisites

- Node.js compatible with Next.js 16.
- NPM.
- PostgreSQL 15 or later.
- Modern browser with webcam and fullscreen support.

### 1. Clone the Repository

```bash
git clone https://github.com/Ramen-18/ProctorX-.git
```

### 2. Navigate to the Project Directory

```bash
cd ProctorX-
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env.local` file in the project root.

Add your PostgreSQL connection string:

```env
DATABASE_URL=your_postgresql_connection_string
```

Replace the placeholder with your actual PostgreSQL database connection string.

Never upload database credentials, passwords or API secrets to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

### 6. Open the Application

Visit:

```text
http://localhost:3000
```

Make sure PostgreSQL is running and the database is configured before starting the application.

## Testing

Manual functional testing was performed in the local development environment.

The following areas were tested successfully:

- Application startup and database connectivity.
- Database schema synchronization.
- Candidate and administrator authentication.
- Examination availability and entry.
- Webcam access and MediaPipe initialization.
- Fullscreen examination environment.
- Face-loss violation detection.
- Violation explanation and examination resumption.
- Examination submission and result calculation.
- Administrator monitoring and candidate management.
- Examination and question management.

The documented functional test cases passed in the tested local environment.

## Limitations

ProctorX is an academic prototype, not a complete enterprise examination-security solution.

- Browser-based monitoring cannot provide complete operating-system-level lockdown.
- Face detection can be affected by lighting, camera quality and face positioning.
- Some legitimate browser events may generate false-positive violations.
- Automated incidents should be reviewed by administrators rather than treated as automatic proof of cheating.

## Future Scope

- Improved face and head-pose monitoring.
- Enhanced multi-face detection.
- Advanced administrator analytics.
- Downloadable incident reports.
- Automated unit, integration and end-to-end testing.
- Improved production deployment and security.
- Better accessibility and browser compatibility.

## Contributors

Developed as a group academic project at Parul University, Department of Computer Science & Engineering.

| Contributor | GitHub |
|---|---|
| Varun Singh | [@varunsingh4706-dev](https://github.com/varunsingh4706-dev) |
| Pruthviraj Vaghela | @Ramen-18 |
| Tarun Raj Tiwari | — |
| Sunny Raj | — |

**Project Guide:** Mrs. Pallavi Sakalley

**Institution:** Parul Institute of Technology, Parul University, Vadodara.

**Academic Year:** 2026–2027

---

*ProctorX demonstrates the integration of full-stack web development, computer vision and automated examination monitoring into a unified online examination platform.*
