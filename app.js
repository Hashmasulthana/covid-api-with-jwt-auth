const express = require('express')
const app = express()
const path = require('path')
const dbpath = path.join(__dirname, 'covid19IndiaPortal.db')
const sqlite3 = require('sqlite3')
const {open} = require('sqlite')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
app.use(express.json())
let db

//Initialization
const Initialization = async () => {
  try {
    db = await open({
      filename: dbpath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('server runs at port number 3000')
    })
  } catch (e) {
    console.log(`erroe ${e}`)
  }
}
Initialization()

//Login API
app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const searchUserQuery = `
        SELECT * 
        FROM
            user
        WHERE
            username = '${username}'    ;
    `
  const dbResult = await db.get(searchUserQuery)
  if (dbResult === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const passwordMatch = await bcrypt.compare(password, dbResult.password)
    if (passwordMatch === true) {
      const payload = {username: username}
      const jwtToken = jwt.sign(payload, 'MY_SEC_KEY')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  }
})

// MiddleWare Function
const authriseUser = (request, response, next) => {
  const authorizationToken = request.headers['authorization']
  let jwtToken
  if (authorizationToken !== undefined) {
    jwtToken = authorizationToken.split(' ')[1]
  }
  if (jwtToken === undefined) {
    response.status(401)
    response.send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'MY_SEC_KEY', async (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        next()
      }
    })
  }
}

//Returns a list of all states in the state table
app.get('/states/', authriseUser, async (request, response) => {
  const getStatesQuery = `
            SELECT 
              state_id AS  stateId,
              state_name AS stateName,
              population

            FROM
              state
            ORDER BY
              state_id;  
          `
  const result = await db.all(getStatesQuery)
  response.send(result)
})

// Returns a state based on the state ID
app.get('/states/:stateId/', authriseUser, async (request, response) => {
  const {stateId} = request.params
  const getStatesQuery = `
            SELECT 
              state_id AS  stateId,
              state_name AS stateName,
              population

            FROM
              state
            WHERE
              state_id = '${stateId}';  
          `
  const result = await db.get(getStatesQuery)
  response.send(result)
})

//Create a district in the district table, district_id is auto-incremented
app.post('/districts/', authriseUser, async (request, response) => {
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const postQuery = `
    INSERT INTO 
        district(district_name,state_id,cases,cured,active,deaths)
    VALUES
        (
          "${districtName}",
          "${stateId}",
          "${cases}",
          "${cured}",
          "${active}",
          "${deaths}"
        );
  `
  await db.run(postQuery)
  response.send('District Successfully Added')
})

//Returns a district based on the district ID
app.get('/districts/:districtId/', authriseUser, async (request, response) => {
  const {districtId} = request.params
  const getQuery = `
    SELECT 
      district_id AS districtId,
      district_name AS districtName,
      state_id AS stateId,
      cases,
      cured,
      active,
      deaths
    FROM district
    WHERE 
       district_id = "${districtId}" ;
  `

  const districts = await db.get(getQuery)
  response.send(districts)
})

// Deletes a district from the district table based on the district ID
app.delete(
  '/districts/:districtId/',
  authriseUser,
  async (request, response) => {
    const {districtId} = request.params
    const deleteQuery = `
    DELETE FROM
      district
    WHERE 
      district_id = "${districtId}"
    `
    await db.run(deleteQuery)
    response.send('District Removed')
  },
)

// Updates the details of a specific district based on the district ID
app.put('/districts/:districtId/', authriseUser, async (request, response) => {
  const {districtId} = request.params
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const getDistictQuery = `
    UPDATE  
        district
    SET
         district_name = "${districtName}",
         state_id = "${stateId}",
         cases = "${cases}",
         cured = "${cured}",
         active =  "${active}",
         deaths = "${deaths}"
    WHERE 
          district_id = "${districtId}";
  `
  await db.run(getDistictQuery)
  response.send('District Details Updated')
})

//Returns the statistics of total cases, cured, active, deaths of a specific state based on state ID
app.get('/states/:stateId/stats/', authriseUser, async (request, response) => {
  const {stateId} = request.params
  const getStatesQuery = `
            SELECT 
              SUM(cases) AS totalCases ,
              SUM(cured) AS totalCured,
              SUM(active) AS totalActive,
              SUM(deaths) AS totalDeaths
            FROM 
              state INNER JOIN district
              ON state.state_id = district.state_id
            WHERE 
              state.state_id = "${stateId}"  
          `
  const result = await db.get(getStatesQuery)
  response.send(result)
})

module.exports = app
