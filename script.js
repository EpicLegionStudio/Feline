
document.addEventListener('scroll', () => {
    const navbar = document.querySelector('.navbar');
    if (window.scrollY > 200) {
        navbar.classList.add('scrolled');
    }else{
        navbar.classList.remove('scrolled');
    }
})

/*
let username;
document.getElementById("myButton").onclick = function(){
     
    username = document.getElementById("myText").value;
    console.log(username);
    document.getElementById("myLabel").innerHTML = "Hello " +  username;
}
const PI = 3.1415926;
let radius;
let circumference; 
radius =  window.prompt("Enter the radius of a circle");
radius = Number(radius);

circumference = 2 * PI * radius;

console.log("The circumference is: " + circumference);



let a, b, c;

a = window.prompt("Enter side A");
a = Number(a);

b = window.prompt("Enter side B");
b = Number(b);

c = Math.sqrt(Math.pow(a, 2) + Math.pow(b, 2));

console.log("Side C: " + c)



document.getElementById("submitButton").onclick = function(){

    a = document.getElementById("aTextBox").value;
    a = Number(a);

    b = document.getElementById("bTextBox").value;
    b = Number(b);

    c = Math.sqrt(Math.pow(a, 2) + Math.pow(b, 2));
    
    document.getElementById("cLabel").innerHTML = "Side C: " + c;

}
*/

let count = 0;

document.getElementById("decreaseBtn").onclick = function(){
    count -= 1;
    document.getElementById("countLabel").innerHTML = count;
}

document.getElementById("resetBtn").onclick = function(){
    count = 0;
    document.getElementById("countLabel").innerHTML = count;
}

document.getElementById("increaseBtn").onclick = function(){
    count += 1;
    document.getElementById("countLabel").innerHTML = count;
}

let x, y, z;

document.getElementById("rollButton").onclick = function(){
     x = Math.floor(Math.random()*20) + 1;
     y = Math.floor(Math.random()*20) + 1;
     z = Math.floor(Math.random()*20) + 1;

    document.getElementById("xlabel").innerHTML = x;
    document.getElementById("ylabel").innerHTML = y;
    document.getElementById("zlabel").innerHTML = z;
}

document.getElementById("myButton").onclick = function(){

    const myCheckBox = document.getElementById("myCheckBox");
    const visaBtn = document.getElementById("visaBtn");
    const mastercardBtn = document.getElementById("mastercardBtn");
    const paypalBtn = document.getElementById("paypalBtn");
    if(myCheckBox.checked){
        console.log("You are subscribed");
    }
    else{
        console.log("You are not subscribed");
    }

    if(visaBtn.checked){
        console.log("You are paying with a Visa!");
    }
    else if(mastercardBtn.checked){
        console.log("You are paying with a MasterCard!");
    }
    else if(paypalBtn.checked){
        console.log("You are paying with PayPal!");
    }
    else{
        console.log("You must select a payment type!");
    }
    
}

let grade = 95;

switch(true){
    case grade >= 90:
        console.log("You did great!");
        break;
    case grade >= 80:
        console.log("You did good!");
        break;
    case grade >= 70:        
    console.log("You did OK!");
        break;
    case grade >= 60:
        console.log("You passed!");
        break;
    case grade >= 50:
        console.log("You failed!");
        break;
    default:
        console.log(grade, "Grade is not a letter grade!");
}

const answer = Math.floor(Math.random() * 10 + 1);
let guesses = 0;

document.getElementById("submitBtn").onclick = function(){
    let guess = document.getElementById("guessField").value;
    guesses += 1

    if(guesses == answer){
        alert(`${answer} is the #. It took you ${guesses} guesses.`);
    }

    else if(guess < answer){
         alert("Too small!");
    }
    else{
        alert("Too large!");
    }
}

document.getElementById("submitButton").onclick = function(){

let temp;

if(document.getElementById("cButton").checked){
    temp = document.getElementById("textBox").value;
    temp = Number(temp);
    temp = toCelsius(temp);
    document.getElementById("tempLabel").innerHTML = temp  + "°C";

}
else if(document.getElementById("fButton").checked){
    temp = document.getElementById("textBox").value;
    temp = Number(temp);
    temp = toFahrenheit(temp);
    document.getElementById("tempLabel").innerHTML = temp  + "°F";
}
else{
    document.getElementById("tempLabel").innerHTML = "Select a unit";
}

}

function toCelsius(temp){
    return (temp - 32) * (5/9);
}

function toFahrenheit(temp){
    return temp * 9/5 + 32;
}