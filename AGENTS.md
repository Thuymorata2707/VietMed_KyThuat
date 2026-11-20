# Repository Guidelines

## Project Structure

This repository contains three applications: `FE/` is the React and TypeScript web client, `BE/` is the NestJS and Prisma API, and `MA/` is the Expo React Native app. Web code and tests live under `FE/src/`; backend modules and Jest specs live under `BE/src/` with end-to-end tests in `BE/test/`; mobile routes and app code live under `MA/src/`, with images and other assets in `MA/assets/`. Shared operational scripts are in `scripts/`. Each application has its own `package.json` and lockfile; run commands from that application directory.

## Build, Test, and Development

- `cd FE && npm run dev` starts the Vite web client; `npm run build` type-checks and builds it.
- `cd FE && npm test` runs the Vitest suite.
- `cd BE && npm run start:dev` runs the API in watch mode; `npm run build` compiles it.
- `cd BE && npm test` runs Jest; `npm run test:e2e` runs the configured end-to-end suite.
- `cd MA && npm start` starts Expo; `npm run ios` and `npm run android` launch native development builds; `npm run lint` runs Expo ESLint.
- Backend schema changes use `npm run db:generate` and, for local migration work, `npm run db:migrate`. Use `db:deploy` only for deploying committed migrations.

## Coding Style and Naming

Follow the existing TypeScript conventions and nearby code. Use two spaces, semicolons, and single quotes in backend files (Prettier settings); React components use descriptive PascalCase names, hooks start with `use`, and utilities use camelCase. NestJS features should stay grouped by domain module, with request validation in DTOs. Keep mobile navigation in Expo Router routes under `MA/src/app/`; place reusable components and helpers outside route files. Use the established UI patterns in each app rather than introducing a new styling or state library for a localized change.

## Testing

Add focused regression tests with behavior changes: Vitest tests in `FE/src/` use `.test.ts` or `.test.tsx`; backend Jest tests use `.spec.ts` beside the module under `BE/src/`, with end-to-end coverage under `BE/test/`. Run the relevant package test command and build after changes. The mobile package currently exposes linting but no test script; use `cd MA && npm run lint` for its available static check.

## Commits and Pull Requests

Recent history uses short, informal summaries (for example, `v1.2 MA`, `Simplify accessory screen`). Keep commit subjects concise and action-oriented. Pull requests should describe the affected app and user-visible behavior, note relevant verification commands, link related issues when available, and include screenshots for UI changes. Call out database migrations and configuration requirements explicitly.

## Configuration and Safety

Keep credentials and environment-specific values out of source control. Review the relevant app's environment/configuration files before running database commands; migration, seed, backup, and cleanup scripts can affect persistent data. Preserve unrelated working-tree changes when making a contribution.

## UI/UX Design Rules — VietMed

### Role

Act as a senior product designer and senior frontend engineer with expertise in enterprise SaaS, medical technology platforms, healthcare management systems, and B2B dashboards. Create interfaces that are visually sophisticated, intuitive, consistent, usable, and production-ready—not merely functional.

### Design Philosophy

- Keep interfaces clean, modern, minimal, and professional, with a clear visual hierarchy and consistent spacing and alignment.
- Avoid unnecessary decoration, generic dashboard patterns, excessive gradients, shadows, rounded cards, oversized headings, and empty space.
- Prioritize usability, information density, and a professional enterprise aesthetic.
- Give each design decision a clear product or usability reason.

### Visual Design

- Use a consistent modern sans-serif font and a clear, readable Vietnamese type hierarchy.
- Use a consistent primary color, neutral backgrounds, and semantic success, warning, error, and information colors. Do not introduce arbitrary colors.
- Follow a consistent 4px/8px spacing rhythm and align elements precisely.
- Reuse consistent border radii, subtle borders, minimal shadows, button heights, input and table heights, and icon sizes.

### Dashboard Design

- Provide professional sidebar and top navigation, a clear page title and supporting description, and a balanced content layout.
- Use meaningful KPI cards, high-quality data visualizations, well-structured tables, useful empty states, and clear loading and error states.
- Do not add KPI cards solely to fill empty space.

### Medical Software Design

Design for reliability, accuracy, professionalism, operational efficiency, and data clarity in a medical equipment management platform. Prioritize device information, serial numbers, equipment status, maintenance history, installation records, service tickets, and inventory management. Make operational tables highly readable.

### UX Requirements

- Give each page a clear primary action, logical information grouping, and predictable navigation.
- Provide helpful validation, appropriate confirmation dialogs, and consistent feedback after actions.
- Ensure all interactive elements work. Do not sacrifice usability for appearance.

### Responsive Design

Support desktop, laptop, tablet, and mobile layouts. Prevent horizontal overflow, broken layouts, overlapping elements, and unreadable tables.

### Code Quality

- Follow the existing project architecture and reuse existing components.
- Prefer reusable design tokens and maintainable components over duplicated styling.
- Preserve business logic, API integrations, and data structures.

### Design Review Before Completion

Before completing a UI task:

1. Review the whole page and its visual hierarchy.
2. Check alignment, spacing, typography, colors, and contrast.
3. Check responsive behavior and empty, loading, and error states.
4. Run the application and inspect the rendered interface.
5. Fix visual defects before declaring the work complete.

Do not consider a page finished just because it compiles. Never follow generic dashboard patterns blindly or present an automatically generated-looking design.
