# System Diagrams

This document contains architectural and flow diagrams for the Ticket Platform POC.

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o{ TICKET : purchases
    USER ||--o{ CART : has
    USER }o--|| ORGANIZER : "belongs to (optional)"

    ORGANIZER ||--o{ EVENT : organizes

    VENUE ||--o{ EVENT : hosts
    VENUE ||--o{ SEAT_TYPE : contains
    VENUE ||--o{ SEAT : contains

    SEAT_TYPE ||--o{ SEAT : categorizes
    SEAT_TYPE ||--o{ EVENT_PRICING : "priced in"

    EVENT ||--o{ TICKET : "generates"
    EVENT ||--o{ EVENT_PRICING : "has pricing for"
    EVENT ||--o{ CART : "items for"

    SEAT ||--o{ TICKET : "assigned to"
    SEAT ||--o{ CART : "reserved in"

    USER {
        string _id PK
        string email UK
        string name
        string userType
        string organizerId FK
    }

    ORGANIZER {
        string _id PK
        string name
        string contactEmail
        boolean isActive
        timestamp createdAt
        timestamp updatedAt
    }

    VENUE {
        string _id PK
        string name
        string address
        string city
        string country
        int capacity
        timestamp createdAt
    }

    SEAT_TYPE {
        string _id PK
        string venueId FK
        string name
        string color
        int position
    }

    SEAT {
        string _id PK
        string venueId FK
        string seatTypeId FK
        string seatNumber UK
        string row
        string section
        boolean isActive
    }

    EVENT {
        string _id PK
        string name
        string venueId FK
        string organizerId FK
        string eventType
        timestamp startTime
        timestamp endTime
        string state
        timestamp createdAt
    }

    EVENT_PRICING {
        string _id PK
        string eventId FK
        string seatTypeId FK
        float price
        string currency
        int availableQuantity
        int soldQuantity
    }

    TICKET {
        string _id PK
        string eventId FK
        string seatId FK
        string userId FK
        string state
        float price
        string currency
        timestamp purchasedAt
        string checkoutSessionId
    }

    CART {
        string _id PK
        string userId FK
        string eventId FK
        string seatId FK
        float price
        timestamp expiresAt
        timestamp createdAt
    }
```

## Ticket State Diagram

```mermaid
stateDiagram-v2
    [*] --> in_cart: User adds seat

    in_cart --> checking_out: User initiates checkout
    in_cart --> cancelled: Cart expires / User removes

    checking_out --> paid: Payment successful
    checking_out --> cancelled: Payment failed / User cancels

    paid --> used: Ticket scanned at event
    paid --> refunded: Refund requested & approved

    used --> [*]
    refunded --> [*]
    cancelled --> [*]

    note right of in_cart
        15 minute expiry
        Seat temporarily reserved
    end note

    note right of checking_out
        Payment processing
        Atomic reservation
    end note

    note right of paid
        Ticket confirmed
        Ready for event
    end note
```

## Event State Diagram

```mermaid
stateDiagram-v2
    [*] --> upcoming: Event created

    upcoming --> selling_tickets: Tickets go on sale
    upcoming --> postponed: Event postponed
    upcoming --> cancelled: Event cancelled

    selling_tickets --> sold_out: All tickets sold
    selling_tickets --> on_going: Event start time reached
    selling_tickets --> postponed: Event postponed
    selling_tickets --> cancelled: Event cancelled

    sold_out --> on_going: Event start time reached
    sold_out --> postponed: Event postponed
    sold_out --> cancelled: Event cancelled

    on_going --> done: Event end time reached

    postponed --> upcoming: New date set
    postponed --> selling_tickets: Resume ticket sales
    postponed --> cancelled: Event cancelled

    done --> [*]
    cancelled --> [*]

    note right of upcoming
        Event scheduled
        Tickets not yet on sale
    end note

    note right of selling_tickets
        Active ticket sales
        Real-time seat selection
    end note

    note right of on_going
        Event in progress
        Automated by cron job
    end note
```

## Checkout & Seat Reservation Sequence Diagram

```mermaid
sequenceDiagram
    actor User
    participant Frontend
    participant Convex
    participant DB

    User->>Frontend: Select seat
    Frontend->>Convex: addToCart(eventId, seatId)

    Convex->>DB: Check event state
    Convex->>DB: Check seat availability
    Convex->>DB: Check existing tickets/carts

    alt Seat available
        Convex->>DB: Insert cart item (15 min expiry)
        DB-->>Convex: Cart ID
        Convex-->>Frontend: Success + expiry time
        Frontend-->>User: Seat reserved (timer shown)
    else Seat unavailable
        Convex-->>Frontend: Error: Seat taken
        Frontend-->>User: Show error
    end

    User->>Frontend: Initiate checkout
    Frontend->>Convex: checkout(cartIds[])

    Convex->>DB: Begin transaction
    loop For each cart item
        Convex->>DB: Verify cart not expired
        Convex->>DB: Verify seat still available
        Convex->>DB: Create ticket (state: checking_out)
        Convex->>DB: Delete cart item
    end

    alt All seats secured
        DB-->>Convex: checkoutSessionId
        Convex-->>Frontend: Success + session ID
        Frontend-->>User: Proceed to payment

        User->>Frontend: Complete payment
        Frontend->>Convex: completePayment(sessionId)

        Convex->>DB: Update tickets to "paid"
        Convex->>DB: Increment soldQuantity
        DB-->>Convex: Success
        Convex-->>Frontend: Payment confirmed
        Frontend-->>User: Show tickets
    else Seat conflict
        Convex->>DB: Rollback transaction
        Convex-->>Frontend: Error: Seats no longer available
        Frontend-->>User: Show error + retry
    end
```

## Authentication & Authorization Flow

```mermaid
sequenceDiagram
    actor User
    participant Frontend
    participant ConvexAuth
    participant Convex
    participant DB

    User->>Frontend: Sign up / Sign in
    Frontend->>ConvexAuth: signIn(email, password)

    ConvexAuth->>DB: Authenticate user
    DB-->>ConvexAuth: User identity

    ConvexAuth->>DB: Query user details + role
    DB-->>ConvexAuth: User object with userType

    ConvexAuth-->>Frontend: Auth session
    Frontend-->>User: Logged in

    User->>Frontend: Perform action (e.g., create event)
    Frontend->>Convex: createEvent(...)

    Convex->>ConvexAuth: getCurrentUser()
    ConvexAuth-->>Convex: User with userType

    alt Has required role
        Convex->>DB: Execute mutation
        DB-->>Convex: Success
        Convex-->>Frontend: Event created
        Frontend-->>User: Success message
    else Insufficient permissions
        Convex-->>Frontend: Error: Access denied
        Frontend-->>User: Show error
    end
```

## Cron Job - Event State Update Flow

```mermaid
sequenceDiagram
    participant Cron as Convex Cron
    participant DB

    Note over Cron: Runs every 1 minute

    Cron->>DB: Query events in selling_tickets/sold_out<br/>where startTime <= now
    DB-->>Cron: Events to start

    loop For each event
        Cron->>DB: Update state to "on_going"
    end

    Cron->>DB: Query events in on_going<br/>where endTime <= now
    DB-->>Cron: Events to finish

    loop For each event
        Cron->>DB: Update state to "done"
    end

    Note over Cron,DB: Ensures events transition<br/>states automatically
```

## Real-Time Seat Availability Architecture

```mermaid
graph TB
    subgraph "Client Side"
        A[User Browser] -->|Live Query| B[Convex React Client]
    end

    subgraph "Convex Backend"
        B -->|Subscribe| C[getAvailableSeats Query]
        C -->|Read| D[(Database)]

        E[addToCart Mutation] -->|Write| D
        F[checkout Mutation] -->|Write| D
        G[completePayment Mutation] -->|Write| D
    end

    D -->|Change Notification| C
    C -->|Real-time Update| B
    B -->|Re-render| A

    style D fill:#f9f,stroke:#333,stroke-width:4px
    style C fill:#bbf,stroke:#333,stroke-width:2px
    style E fill:#bfb,stroke:#333,stroke-width:2px
    style F fill:#bfb,stroke:#333,stroke-width:2px
    style G fill:#bfb,stroke:#333,stroke-width:2px
```

## Monorepo Structure

```mermaid
graph TB
    subgraph "Root"
        A[pnpm-workspace.yaml]
        B[tsconfig.json]
        C[package.json]
    end

    subgraph "packages/types"
        D[@ticket-platform/types]
        D1[Shared TypeScript types]
        D2[State machine logic]
        D3[Role permissions]
    end

    subgraph "apps/frontend"
        E[Next.js 15]
        E1[UI Components]
        E2[Convex React Client]
        E3[Pages & Routes]
    end

    subgraph "apps/convex"
        F[Convex Backend]
        F1[Schema]
        F2[Mutations]
        F3[Queries]
        F4[Cron Jobs]
        F5[Auth]
    end

    A --> D
    A --> E
    A --> F

    E --> D
    F --> D

    E2 -->|API Calls| F
    F -->|Generated Types| E2

    style D fill:#ffd,stroke:#333,stroke-width:2px
    style E fill:#dff,stroke:#333,stroke-width:2px
    style F fill:#fdf,stroke:#333,stroke-width:2px
```

## User Role Hierarchy

```mermaid
graph TD
    A[super_admin] -->|Can do everything| B[All Permissions]

    C[moderator] -->|Platform moderation| D[View/Refund/Cancel]

    E[organizer_admin] -->|Manage organizer| F[Create/Update Events]
    E -->|Manage team| G[Add organizer_staff]

    H[organizer_staff] -->|Limited organizer access| I[Update Events]
    H -->|Event operations| J[Scan Tickets]

    K[seller] -->|Ticket operations| L[View/Purchase Tickets]

    M[customer] -->|Ticket operations| L

    style A fill:#f66,stroke:#333,stroke-width:3px
    style C fill:#f96,stroke:#333,stroke-width:2px
    style E fill:#9f6,stroke:#333,stroke-width:2px
    style H fill:#9f9,stroke:#333,stroke-width:2px
    style K fill:#99f,stroke:#333,stroke-width:2px
    style M fill:#99f,stroke:#333,stroke-width:2px
```
