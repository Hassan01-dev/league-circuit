-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Sport" AS ENUM ('PUBG', 'CODM', 'CS2', 'DOTA2', 'CRICKET', 'FOOTBALL', 'GENERIC');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'LIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('ADMIN', 'SCORER');

-- CreateEnum
CREATE TYPE "TeamStatus" AS ENUM ('PENDING', 'APPROVED');

-- CreateEnum
CREATE TYPE "RosterRole" AS ENUM ('CAPTAIN', 'PLAYER', 'SUBSTITUTE');

-- CreateEnum
CREATE TYPE "StageType" AS ENUM ('SINGLE_MATCH', 'ROUND_ROBIN', 'GROUPS', 'SINGLE_ELIM', 'DOUBLE_ELIM', 'LADDER', 'SWISS', 'LEADERBOARD');

-- CreateEnum
CREATE TYPE "Side" AS ENUM ('HOME', 'AWAY');

-- CreateEnum
CREATE TYPE "FixtureStatus" AS ENUM ('PENDING', 'SCHEDULED', 'LIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "FixtureOutcome" AS ENUM ('DECIDED', 'DRAW', 'NO_RESULT', 'WALKOVER');

-- CreateEnum
CREATE TYPE "BracketSide" AS ENUM ('UPPER', 'LOWER', 'GRAND_FINAL');

-- CreateEnum
CREATE TYPE "PubgMode" AS ENUM ('BATTLE_ROYALE', 'TDM');

-- CreateEnum
CREATE TYPE "CodmMode" AS ENUM ('BATTLE_ROYALE', 'MULTIPLAYER');

-- CreateEnum
CREATE TYPE "CodmMpMode" AS ENUM ('HARDPOINT', 'SEARCH_AND_DESTROY', 'CONTROL', 'DOMINATION', 'TEAM_DEATHMATCH');

-- CreateEnum
CREATE TYPE "FootballEventType" AS ENUM ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL', 'PENALTY_MISS', 'YELLOW', 'RED', 'SUB');

-- CreateEnum
CREATE TYPE "TossDecision" AS ENUM ('BAT', 'BOWL');

-- CreateEnum
CREATE TYPE "CricketExtra" AS ENUM ('NONE', 'WIDE', 'NO_BALL', 'PENALTY', 'DEAD_BALL');

-- CreateEnum
CREATE TYPE "CricketWicket" AS ENUM ('BOWLED', 'CAUGHT', 'LBW', 'RUN_OUT', 'STUMPED', 'HIT_WICKET', 'RETIRED_HURT', 'RETIRED_OUT', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerifiedAt" TIMESTAMP(3),
    "name" TEXT NOT NULL,
    "passwordHash" TEXT,
    "googleId" TEXT,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nickname" TEXT,
    "photoUrl" TEXT,
    "email" TEXT,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "sport" "Sport" NOT NULL,
    "name" TEXT NOT NULL,
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
    "description" TEXT,
    "rules" TEXT,
    "bannerUrl" TEXT,
    "location" TEXT,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "currency" TEXT,
    "entryFee" DECIMAL(12,2),
    "pointsWin" INTEGER NOT NULL DEFAULT 3,
    "pointsDraw" INTEGER NOT NULL DEFAULT 1,
    "pointsLoss" INTEGER NOT NULL DEFAULT 0,
    "pointsNoResult" INTEGER NOT NULL DEFAULT 1,
    "registrationOpen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentStaff" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "userId" UUID,
    "role" "StaffRole" NOT NULL DEFAULT 'ADMIN',
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentFollow" (
    "userId" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentFollow_pkey" PRIMARY KEY ("userId","tournamentId")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "authorId" UUID,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT,
    "logoUrl" TEXT,
    "status" "TeamStatus" NOT NULL DEFAULT 'APPROVED',
    "feePaid" BOOLEAN NOT NULL DEFAULT false,
    "contact" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamPlayer" (
    "teamId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "role" "RosterRole" NOT NULL DEFAULT 'PLAYER',
    "number" INTEGER,

    CONSTRAINT "TeamPlayer_pkey" PRIMARY KEY ("teamId","playerId")
);

-- CreateTable
CREATE TABLE "Stage" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "type" "StageType" NOT NULL,
    "legs" INTEGER NOT NULL DEFAULT 1,
    "bestOf" INTEGER NOT NULL DEFAULT 1,
    "finalBestOf" INTEGER,
    "groupCount" INTEGER,
    "advancePerGroup" INTEGER,
    "thirdPlace" BOOLEAN NOT NULL DEFAULT false,
    "swissRounds" INTEGER,

    CONSTRAINT "Stage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageEntry" (
    "stageId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "group" TEXT,
    "seed" INTEGER,
    "pointsAdjust" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StageEntry_pkey" PRIMARY KEY ("stageId","teamId")
);

-- CreateTable
CREATE TABLE "Fixture" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 1,
    "group" TEXT,
    "bracket" "BracketSide",
    "label" TEXT,
    "status" "FixtureStatus" NOT NULL DEFAULT 'SCHEDULED',
    "bestOf" INTEGER NOT NULL DEFAULT 1,
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "venue" TEXT,
    "streamUrl" TEXT,
    "homeTeamId" UUID,
    "awayTeamId" UUID,
    "scoreHome" INTEGER,
    "scoreAway" INTEGER,
    "summaryHome" TEXT,
    "summaryAway" TEXT,
    "outcome" "FixtureOutcome",
    "winner" "Side",
    "resultNote" TEXT,
    "playerOfMatchId" UUID,
    "nextFixtureId" UUID,
    "nextSlot" INTEGER,
    "loserNextFixtureId" UUID,
    "loserNextSlot" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lineup" (
    "fixtureId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "side" "Side" NOT NULL,
    "starter" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER,

    CONSTRAINT "Lineup_pkey" PRIMARY KEY ("fixtureId","playerId")
);

-- CreateTable
CREATE TABLE "Prize" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "place" INTEGER,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,2),
    "reward" TEXT,
    "teamId" UUID,
    "playerId" UUID,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "Prize_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrMatch" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "map" TEXT,
    "status" "FixtureStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "roomId" TEXT,
    "roomPassword" TEXT,

    CONSTRAINT "BrMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrResult" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "placement" INTEGER,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "penalty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BrResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrPlayerResult" (
    "resultId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER,
    "damage" INTEGER,

    CONSTRAINT "BrPlayerResult_pkey" PRIMARY KEY ("resultId","playerId")
);

-- CreateTable
CREATE TABLE "PubgSettings" (
    "tournamentId" UUID NOT NULL,
    "mode" "PubgMode" NOT NULL DEFAULT 'BATTLE_ROYALE',
    "teamSize" INTEGER NOT NULL DEFAULT 4,
    "placementPoints" INTEGER[] DEFAULT ARRAY[10, 6, 5, 4, 3, 2, 1, 1]::INTEGER[],
    "killPoints" INTEGER NOT NULL DEFAULT 1,
    "teamsPerLobby" INTEGER NOT NULL DEFAULT 16,
    "maps" TEXT[] DEFAULT ARRAY['Erangel', 'Miramar', 'Sanhok']::TEXT[],
    "killLimit" INTEGER NOT NULL DEFAULT 40,
    "timeLimitMin" INTEGER NOT NULL DEFAULT 10,

    CONSTRAINT "PubgSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "PubgTdmRound" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "map" TEXT,
    "killsHome" INTEGER NOT NULL DEFAULT 0,
    "killsAway" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PubgTdmRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PubgTdmPlayerStat" (
    "roundId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PubgTdmPlayerStat_pkey" PRIMARY KEY ("roundId","playerId")
);

-- CreateTable
CREATE TABLE "CodmSettings" (
    "tournamentId" UUID NOT NULL,
    "mode" "CodmMode" NOT NULL DEFAULT 'MULTIPLAYER',
    "teamSize" INTEGER NOT NULL DEFAULT 5,
    "modeRotation" "CodmMpMode"[] DEFAULT ARRAY['HARDPOINT', 'SEARCH_AND_DESTROY', 'CONTROL', 'HARDPOINT', 'SEARCH_AND_DESTROY']::"CodmMpMode"[],
    "mapPool" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "placementPoints" INTEGER[] DEFAULT ARRAY[10, 6, 5, 4, 3, 2, 1, 1]::INTEGER[],
    "killPoints" INTEGER NOT NULL DEFAULT 1,
    "teamsPerLobby" INTEGER NOT NULL DEFAULT 25,
    "maps" TEXT[] DEFAULT ARRAY['Isolated', 'Blackout']::TEXT[],

    CONSTRAINT "CodmSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "CodmMap" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "mode" "CodmMpMode" NOT NULL,
    "mapName" TEXT,
    "scoreHome" INTEGER NOT NULL DEFAULT 0,
    "scoreAway" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CodmMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodmPlayerStat" (
    "mapId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CodmPlayerStat_pkey" PRIMARY KEY ("mapId","playerId")
);

-- CreateTable
CREATE TABLE "CsSettings" (
    "tournamentId" UUID NOT NULL,
    "roundsToWin" INTEGER NOT NULL DEFAULT 13,
    "overtime" BOOLEAN NOT NULL DEFAULT true,
    "mapPool" TEXT[] DEFAULT ARRAY['Ancient', 'Anubis', 'Dust2', 'Inferno', 'Mirage', 'Nuke', 'Train']::TEXT[],
    "mapVeto" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CsSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "CsMap" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "mapName" TEXT,
    "pickedBy" "Side",
    "scoreHome" INTEGER NOT NULL DEFAULT 0,
    "scoreAway" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CsMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CsPlayerStat" (
    "mapId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "adr" DOUBLE PRECISION,

    CONSTRAINT "CsPlayerStat_pkey" PRIMARY KEY ("mapId","playerId")
);

-- CreateTable
CREATE TABLE "DotaSettings" (
    "tournamentId" UUID NOT NULL,
    "trackHeroes" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "DotaSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "DotaGame" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "radiant" "Side" NOT NULL DEFAULT 'HOME',
    "winner" "Side",
    "durationMin" INTEGER,
    "killsHome" INTEGER,
    "killsAway" INTEGER,

    CONSTRAINT "DotaGame_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DotaPlayerStat" (
    "gameId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "hero" TEXT,
    "kills" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "netWorth" INTEGER,

    CONSTRAINT "DotaPlayerStat_pkey" PRIMARY KEY ("gameId","playerId")
);

-- CreateTable
CREATE TABLE "FootballSettings" (
    "tournamentId" UUID NOT NULL,
    "playersPerSide" INTEGER NOT NULL DEFAULT 11,
    "halfMinutes" INTEGER NOT NULL DEFAULT 45,
    "extraTime" BOOLEAN NOT NULL DEFAULT false,
    "penalties" BOOLEAN NOT NULL DEFAULT true,
    "maxSubs" INTEGER,

    CONSTRAINT "FootballSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "FootballMatch" (
    "fixtureId" UUID NOT NULL,
    "extraTime" BOOLEAN NOT NULL DEFAULT false,
    "pensHome" INTEGER,
    "pensAway" INTEGER,

    CONSTRAINT "FootballMatch_pkey" PRIMARY KEY ("fixtureId")
);

-- CreateTable
CREATE TABLE "FootballEvent" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "side" "Side" NOT NULL,
    "type" "FootballEventType" NOT NULL,
    "minute" INTEGER,
    "playerId" UUID,
    "relatedPlayerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FootballEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CricketSettings" (
    "tournamentId" UUID NOT NULL,
    "oversPerInnings" INTEGER NOT NULL DEFAULT 20,
    "playersPerSide" INTEGER NOT NULL DEFAULT 11,
    "ballsPerOver" INTEGER NOT NULL DEFAULT 6,
    "maxOversPerBowler" INTEGER,
    "wideRuns" INTEGER NOT NULL DEFAULT 1,
    "noBallRuns" INTEGER NOT NULL DEFAULT 1,
    "freeHit" BOOLEAN NOT NULL DEFAULT true,
    "lastManStands" BOOLEAN NOT NULL DEFAULT false,
    "superOver" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CricketSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "CricketMatch" (
    "fixtureId" UUID NOT NULL,
    "tossWinner" "Side",
    "tossDecision" "TossDecision",
    "overs" INTEGER,

    CONSTRAINT "CricketMatch_pkey" PRIMARY KEY ("fixtureId")
);

-- CreateTable
CREATE TABLE "CricketInnings" (
    "id" UUID NOT NULL,
    "fixtureId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "battingSide" "Side" NOT NULL,
    "isSuperOver" BOOLEAN NOT NULL DEFAULT false,
    "closed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CricketInnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CricketBall" (
    "id" UUID NOT NULL,
    "inningsId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "strikerId" UUID NOT NULL,
    "nonStrikerId" UUID NOT NULL,
    "bowlerId" UUID NOT NULL,
    "batRuns" INTEGER NOT NULL DEFAULT 0,
    "boundary" BOOLEAN NOT NULL DEFAULT false,
    "extra" "CricketExtra" NOT NULL DEFAULT 'NONE',
    "extraRuns" INTEGER NOT NULL DEFAULT 0,
    "byes" INTEGER NOT NULL DEFAULT 0,
    "legBye" BOOLEAN NOT NULL DEFAULT false,
    "isFreeHit" BOOLEAN NOT NULL DEFAULT false,
    "wicket" "CricketWicket",
    "dismissedNonStriker" BOOLEAN NOT NULL DEFAULT false,
    "fielderId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CricketBall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE INDEX "Player_email_idx" ON "Player"("email");

-- CreateIndex
CREATE INDEX "Player_userId_idx" ON "Player"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Player_ownerId_email_key" ON "Player"("ownerId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Tournament_slug_key" ON "Tournament"("slug");

-- CreateIndex
CREATE INDEX "Tournament_ownerId_idx" ON "Tournament"("ownerId");

-- CreateIndex
CREATE INDEX "TournamentStaff_email_idx" ON "TournamentStaff"("email");

-- CreateIndex
CREATE INDEX "TournamentStaff_userId_idx" ON "TournamentStaff"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentStaff_tournamentId_email_key" ON "TournamentStaff"("tournamentId", "email");

-- CreateIndex
CREATE INDEX "Announcement_tournamentId_createdAt_idx" ON "Announcement"("tournamentId", "createdAt");

-- CreateIndex
CREATE INDEX "Team_tournamentId_idx" ON "Team"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "Stage_tournamentId_order_key" ON "Stage"("tournamentId", "order");

-- CreateIndex
CREATE INDEX "Fixture_stageId_round_idx" ON "Fixture"("stageId", "round");

-- CreateIndex
CREATE INDEX "Fixture_tournamentId_idx" ON "Fixture"("tournamentId");

-- CreateIndex
CREATE INDEX "Prize_tournamentId_idx" ON "Prize"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "BrMatch_stageId_number_key" ON "BrMatch"("stageId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "BrResult_matchId_teamId_key" ON "BrResult"("matchId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "PubgTdmRound_fixtureId_number_key" ON "PubgTdmRound"("fixtureId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CodmMap_fixtureId_number_key" ON "CodmMap"("fixtureId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CsMap_fixtureId_number_key" ON "CsMap"("fixtureId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "DotaGame_fixtureId_number_key" ON "DotaGame"("fixtureId", "number");

-- CreateIndex
CREATE INDEX "FootballEvent_fixtureId_idx" ON "FootballEvent"("fixtureId");

-- CreateIndex
CREATE UNIQUE INDEX "CricketInnings_fixtureId_number_key" ON "CricketInnings"("fixtureId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CricketBall_inningsId_seq_key" ON "CricketBall"("inningsId", "seq");

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStaff" ADD CONSTRAINT "TournamentStaff_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStaff" ADD CONSTRAINT "TournamentStaff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentFollow" ADD CONSTRAINT "TournamentFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentFollow" ADD CONSTRAINT "TournamentFollow_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPlayer" ADD CONSTRAINT "TeamPlayer_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPlayer" ADD CONSTRAINT "TeamPlayer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stage" ADD CONSTRAINT "Stage_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEntry" ADD CONSTRAINT "StageEntry_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEntry" ADD CONSTRAINT "StageEntry_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_homeTeamId_fkey" FOREIGN KEY ("homeTeamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_awayTeamId_fkey" FOREIGN KEY ("awayTeamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_playerOfMatchId_fkey" FOREIGN KEY ("playerOfMatchId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_nextFixtureId_fkey" FOREIGN KEY ("nextFixtureId") REFERENCES "Fixture"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_loserNextFixtureId_fkey" FOREIGN KEY ("loserNextFixtureId") REFERENCES "Fixture"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lineup" ADD CONSTRAINT "Lineup_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lineup" ADD CONSTRAINT "Lineup_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prize" ADD CONSTRAINT "Prize_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prize" ADD CONSTRAINT "Prize_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prize" ADD CONSTRAINT "Prize_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrMatch" ADD CONSTRAINT "BrMatch_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrResult" ADD CONSTRAINT "BrResult_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "BrMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrResult" ADD CONSTRAINT "BrResult_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrPlayerResult" ADD CONSTRAINT "BrPlayerResult_resultId_fkey" FOREIGN KEY ("resultId") REFERENCES "BrResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrPlayerResult" ADD CONSTRAINT "BrPlayerResult_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PubgSettings" ADD CONSTRAINT "PubgSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PubgTdmRound" ADD CONSTRAINT "PubgTdmRound_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PubgTdmPlayerStat" ADD CONSTRAINT "PubgTdmPlayerStat_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "PubgTdmRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PubgTdmPlayerStat" ADD CONSTRAINT "PubgTdmPlayerStat_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodmSettings" ADD CONSTRAINT "CodmSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodmMap" ADD CONSTRAINT "CodmMap_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodmPlayerStat" ADD CONSTRAINT "CodmPlayerStat_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "CodmMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodmPlayerStat" ADD CONSTRAINT "CodmPlayerStat_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CsSettings" ADD CONSTRAINT "CsSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CsMap" ADD CONSTRAINT "CsMap_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CsPlayerStat" ADD CONSTRAINT "CsPlayerStat_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "CsMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CsPlayerStat" ADD CONSTRAINT "CsPlayerStat_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DotaSettings" ADD CONSTRAINT "DotaSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DotaGame" ADD CONSTRAINT "DotaGame_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DotaPlayerStat" ADD CONSTRAINT "DotaPlayerStat_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "DotaGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DotaPlayerStat" ADD CONSTRAINT "DotaPlayerStat_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FootballSettings" ADD CONSTRAINT "FootballSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FootballMatch" ADD CONSTRAINT "FootballMatch_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FootballEvent" ADD CONSTRAINT "FootballEvent_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FootballEvent" ADD CONSTRAINT "FootballEvent_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FootballEvent" ADD CONSTRAINT "FootballEvent_relatedPlayerId_fkey" FOREIGN KEY ("relatedPlayerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketSettings" ADD CONSTRAINT "CricketSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketMatch" ADD CONSTRAINT "CricketMatch_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketInnings" ADD CONSTRAINT "CricketInnings_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketBall" ADD CONSTRAINT "CricketBall_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "CricketInnings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketBall" ADD CONSTRAINT "CricketBall_strikerId_fkey" FOREIGN KEY ("strikerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketBall" ADD CONSTRAINT "CricketBall_nonStrikerId_fkey" FOREIGN KEY ("nonStrikerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketBall" ADD CONSTRAINT "CricketBall_bowlerId_fkey" FOREIGN KEY ("bowlerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CricketBall" ADD CONSTRAINT "CricketBall_fielderId_fkey" FOREIGN KEY ("fielderId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

